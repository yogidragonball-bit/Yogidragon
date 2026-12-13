import React, { useState } from 'react';
import { ArrowLeft, Camera, Check, Info, ShieldCheck } from 'lucide-react';
import {
  ActivityLevel,
  BodyProfile,
  EquipmentOption,
  FitnessLevel,
  GoalOption,
  SexOption,
  WorkoutPlan,
} from '../types';
import {
  calculateNutritionTargets,
  checkSafeWeightTimeline,
  cmToFtIn,
  ftInToCm,
  getTodayDateKey,
  kgToLb,
  lbToKg,
} from '../utils/nutrition';
import { generateWorkoutPlanApi, getBodyEstimateNoteApi } from '../services/api';
import {
  saveBodyProfile,
  saveProgressPhoto,
  saveWorkoutPlan,
  updateUserAccount,
  upsertMemory,
} from '../services/dataService';
import { EXERCISE_LIBRARY } from '../utils/exercises';

interface OnboardingWizardProps {
  userId: string;
  userName: string;
  onComplete: (profile: BodyProfile, plan: WorkoutPlan) => void;
}

async function compressImageDataUrl(file: File, maxDim = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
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
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function buildFallbackPlan(profile: BodyProfile): Omit<WorkoutPlan, 'userId'> {
  const allowedEquip =
    profile.equipment === 'home_none'
      ? ['none']
      : profile.equipment === 'home_dumbbells'
      ? ['none', 'dumbbells', 'bands']
      : ['none', 'dumbbells', 'bands', 'gym'];
  const safeExercises = EXERCISE_LIBRARY.filter(
    (e) =>
      allowedEquip.includes(e.equipment) &&
      !e.contraindications.some((c) => profile.injuries.includes(c))
  );
  const pick = (group: string, fallbackIdx: number) =>
    safeExercises.find((e) => e.muscleGroup === group) || safeExercises[fallbackIdx % safeExercises.length];

  const daysCount = Math.max(1, Math.min(7, profile.daysPerWeek || 3));
  const dayNames = ['Day 1 · Full Body Foundation', 'Day 2 · Upper & Core', 'Day 3 · Lower & Stamina', 'Day 4 · Active Mobility', 'Day 5 · Strength Mix', 'Day 6 · Conditioning', 'Day 7 · Light Recovery'];
  const days = Array.from({ length: daysCount }, (_, i) => {
    const legs = pick('Legs', i);
    const chest = pick('Chest', i + 1);
    const back = pick('Back', i + 2);
    const core = pick('Core', i + 3);
    return {
      dayIndex: i,
      dayName: dayNames[i],
      focus: i % 2 === 0 ? 'Strength & Stability' : 'Balanced Movement',
      durationMin: profile.sessionMinutes,
      warmUp: ['2 min easy marching in place', 'Arm circles & gentle torso twists (10 each)'],
      exercises: [legs, chest, back, core].map((ex) => ({
        exerciseId: ex.id,
        name: ex.name,
        sets: profile.level === 'beginner' ? 2 : 3,
        reps: ex.defaultReps,
        restSec: ex.defaultRestSec,
        notes: ex.steps[0],
      })),
      coolDown: ['30s deep breathing', 'Cat-Cow or gentle hamstring stretch'],
    };
  });

  return {
    title: `${daysCount}-Day ${profile.level.charAt(0).toUpperCase() + profile.level.slice(1)} Plan`,
    whyChosen: `Built around your ${profile.sessionMinutes}-minute schedule, ${profile.equipment.replace('_', ' ')} setup, and goal (${profile.goal.replace('_', ' ')})${profile.injuries.length ? ` while avoiding stress on ${profile.injuries.join(', ')}` : ''}.`,
    weekNumber: 1,
    deloadWeek: false,
    days,
  };
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  userId,
  userName,
  onComplete,
}) => {
  const [step, setStep] = useState(1);
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric');
  const [showMeasureTip, setShowMeasureTip] = useState(false);

  // Step 1
  const [age, setAge] = useState(28);
  const [sex, setSex] = useState<SexOption>('prefer_not_to_say');
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(70);
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [hipsCm, setHipsCm] = useState('');
  const [armCm, setArmCm] = useState('');

  // Step 2
  const [frontPhoto, setFrontPhoto] = useState<string | null>(null);
  const [sidePhoto, setSidePhoto] = useState<string | null>(null);
  const [roughNote, setRoughNote] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  // Step 3
  const [goal, setGoal] = useState<GoalOption>('stay_active');
  const [targetWeightKg, setTargetWeightKg] = useState<string>('');
  const [timeframeWeeks, setTimeframeWeeks] = useState(12);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('lightly_active');

  // Step 4
  const [level, setLevel] = useState<FitnessLevel>('beginner');
  const [showFitnessTest, setShowFitnessTest] = useState(false);
  const [testPushups, setTestPushups] = useState(8);
  const [testSquats, setTestSquats] = useState(15);
  const [testPlankSec, setTestPlankSec] = useState(30);
  const [equipment, setEquipment] = useState<EquipmentOption>('home_none');
  const [daysPerWeek, setDaysPerWeek] = useState(3);
  const [sessionMinutes, setSessionMinutes] = useState(30);
  const [injuries, setInjuries] = useState<string[]>([]);
  const [injuryNotes, setInjuryNotes] = useState('');
  const [foodPreferences, setFoodPreferences] = useState<string[]>([]);
  const [allergies, setAllergies] = useState('');

  // Step 5
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generatedPlan, setGeneratedPlan] = useState<Omit<WorkoutPlan, 'userId'> | null>(null);
  const [error, setError] = useState('');

  const isUnder18 = age < 18;
  const ftIn = cmToFtIn(heightCm);
  const weightLb = kgToLb(weightKg);

  const builtProfile: BodyProfile = {
    userId,
    age,
    isUnder18,
    sex,
    heightCm,
    weightKg,
    ...(targetWeightKg && !isUnder18 ? { targetWeightKg: Number(targetWeightKg) } : {}),
    ...(timeframeWeeks && !isUnder18 ? { timeframeWeeks } : {}),
    goal,
    activityLevel,
    level,
    equipment,
    daysPerWeek,
    sessionMinutes,
    injuries,
    injuryNotes: injuryNotes.trim(),
    foodPreferences,
    allergies: allergies.trim(),
    measurements: {
      ...(waistCm ? { waistCm: Number(waistCm) } : {}),
      ...(chestCm ? { chestCm: Number(chestCm) } : {}),
      ...(hipsCm ? { hipsCm: Number(hipsCm) } : {}),
      ...(armCm ? { armCm: Number(armCm) } : {}),
    },
    ...calculateNutritionTargets({
      age,
      isUnder18,
      sex,
      heightCm,
      weightKg,
      targetWeightKg: targetWeightKg ? Number(targetWeightKg) : undefined,
      timeframeWeeks,
      goal,
      activityLevel,
    }),
    lastCheckInAt: getTodayDateKey(),
  };

  const safeRateCheck = checkSafeWeightTimeline(
    weightKg,
    targetWeightKg ? Number(targetWeightKg) : undefined,
    timeframeWeeks,
    goal
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, view: 'front' | 'side') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      const compressed = await compressImageDataUrl(file);
      if (view === 'front') {
        setFrontPhoto(compressed);
        try {
          const note = await getBodyEstimateNoteApi(compressed, 'image/jpeg');
          setRoughNote(note);
        } catch {
          setRoughNote('Rough estimate: Baseline front photo saved for personal comparison.');
        }
      } else {
        setSidePhoto(compressed);
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRecommendLevel = () => {
    if (testPushups >= 25 && testSquats >= 35 && testPlankSec >= 75) {
      setLevel('advanced');
    } else if (testPushups >= 10 && testSquats >= 20 && testPlankSec >= 40) {
      setLevel('intermediate');
    } else {
      setLevel('beginner');
    }
  };

  const goNext = async () => {
    setError('');
    if (step === 1) {
      if (age < 10 || age > 120 || heightCm < 90 || heightCm > 250 || weightKg < 25 || weightKg > 350) {
        setError('Please enter sensible values for age, height, and weight.');
        return;
      }
      if (isUnder18) {
        setStep(3); // Skip body photo step for under-18
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    if (step === 3) {
      setStep(4);
      return;
    }
    if (step === 4) {
      setStep(5);
      setGenerating(true);
      try {
        const aiPlan = await generateWorkoutPlanApi({
          profile: builtProfile,
          performanceSummary: 'Initial Week 1 baseline plan',
          weekNumber: 1,
          isDeload: false,
        });
        setGeneratedPlan(aiPlan);
      } catch {
        setGeneratedPlan(buildFallbackPlan(builtProfile));
      } finally {
        setGenerating(false);
      }
    }
  };

  const goBack = () => {
    setError('');
    if (step === 3 && isUnder18) {
      setStep(1);
    } else if (step > 1) {
      setStep((s) => s - 1);
    }
  };

  const handleFinish = async () => {
    if (!generatedPlan) return;
    setSaving(true);
    setError('');
    try {
      await saveBodyProfile(userId, builtProfile);
      const savedPlan = await saveWorkoutPlan(userId, generatedPlan);

      const dateKey = getTodayDateKey();
      if (!isUnder18 && frontPhoto) {
        await saveProgressPhoto(userId, {
          view: 'front',
          dateKey,
          imageData: frontPhoto,
          roughEstimateNote: roughNote || 'Rough estimate: Baseline photo saved.',
          weightKg,
        });
      }
      if (!isUnder18 && sidePhoto) {
        await saveProgressPhoto(userId, {
          view: 'side',
          dateKey,
          imageData: sidePhoto,
          weightKg,
        });
      }

      // Seed editable Digi memories from onboarding answers
      await Promise.all([
        upsertMemory(userId, { key: 'Primary Goal', value: goal.replace('_', ' '), category: 'Fitness' }),
        upsertMemory(userId, { key: 'Equipment & Level', value: `${level}, ${equipment.replace('_', ' ')}`, category: 'Fitness' }),
        ...(foodPreferences.length > 0
          ? [upsertMemory(userId, { key: 'Food Preferences', value: foodPreferences.join(', '), category: 'Nutrition' })]
          : []),
        ...(allergies.trim()
          ? [upsertMemory(userId, { key: 'Allergies', value: allergies.trim(), category: 'Nutrition' })]
          : []),
        ...(injuries.length > 0 || injuryNotes.trim()
          ? [upsertMemory(userId, { key: 'Limits & Injuries', value: `${injuries.join(', ')} ${injuryNotes}`.trim(), category: 'Safety' })]
          : []),
      ]);

      await updateUserAccount(userId, {
        onboardingComplete: true,
        preferences: {
          theme: 'system',
          units,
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
        },
      });

      onComplete(builtProfile, savedPlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save your setup. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <div className="max-w-2xl mx-auto">
        {/* Progress bar */}
        <div className="mb-6">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            <span>Step {step} of 5</span>
            <span>Hi {userName}, let’s personalize Ultimate Health</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-200"
              style={{ width: `${(step / 5) * 100}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          {/* STEP 1: BASICS */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">Your basics</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Used only to tailor safe workout intensity and daily nutrition guides.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
                  {(['metric', 'imperial'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUnits(u)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors min-h-[36px] ${
                        units === u
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {u === 'metric' ? 'kg / cm' : 'lb / ft'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Age *
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={110}
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Sex (for calorie formula only)
                  </label>
                  <select
                    value={sex}
                    onChange={(e) => setSex(e.target.value as SexOption)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm min-h-[44px]"
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              {isUnder18 && (
                <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 p-3.5 text-xs text-indigo-800 dark:text-indigo-200">
                  Since you are under 18, Ultimate Health will skip calorie targets, weight-loss goals, and body photos, and focus purely on fun, safe activity and healthy habits.
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                {units === 'metric' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Height (cm) *
                    </label>
                    <input
                      type="number"
                      min={90}
                      max={250}
                      value={heightCm}
                      onChange={(e) => setHeightCm(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Height (ft / in) *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={3}
                        max={8}
                        value={ftIn.feet}
                        onChange={(e) => setHeightCm(ftInToCm(Number(e.target.value), ftIn.inches))}
                        className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-mono min-h-[44px]"
                        aria-label="Feet"
                      />
                      <input
                        type="number"
                        min={0}
                        max={11}
                        value={ftIn.inches}
                        onChange={(e) => setHeightCm(ftInToCm(ftIn.feet, Number(e.target.value)))}
                        className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-mono min-h-[44px]"
                        aria-label="Inches"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Current weight ({units === 'metric' ? 'kg' : 'lb'}) *
                  </label>
                  <input
                    type="number"
                    min={25}
                    max={600}
                    value={units === 'metric' ? weightKg : weightLb}
                    onChange={(e) =>
                      setWeightKg(units === 'metric' ? Number(e.target.value) : lbToKg(Number(e.target.value)))
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
                  />
                </div>
              </div>

              {/* Optional Measurements */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Optional body measurements (cm)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMeasureTip((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400"
                  >
                    <Info className="w-3.5 h-3.5" />
                    How to measure
                  </button>
                </div>
                {showMeasureTip && (
                  <p className="mt-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300">
                    Use a soft tape gently without pulling tight: waist just above belly button, chest at fullest point, hips at widest point, and arm relaxed mid-bicep.
                  </p>
                )}
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Waist', val: waistCm, set: setWaistCm },
                    { label: 'Chest', val: chestCm, set: setChestCm },
                    { label: 'Hips', val: hipsCm, set: setHipsCm },
                    { label: 'Arm', val: armCm, set: setArmCm },
                  ].map((m) => (
                    <div key={m.label}>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{m.label}</label>
                      <input
                        type="number"
                        placeholder="cm"
                        value={m.val}
                        onChange={(e) => m.set(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono min-h-[40px]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: BODY PHOTO */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                  Baseline progress photo (optional)
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Good light, fitted clothing, phone at chest height.
                </p>
              </div>

              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <p className="text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  Your photos are private, visible only to you, and used for progress tracking. You can delete them anytime in Settings.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {(['front', 'side'] as const).map((view) => {
                  const preview = view === 'front' ? frontPhoto : sidePhoto;
                  return (
                    <label
                      key={view}
                      className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 p-5 flex flex-col items-center justify-center text-center min-h-[210px] transition-colors bg-slate-50 dark:bg-slate-800/40"
                    >
                      {preview ? (
                        <img
                          src={preview}
                          alt={`${view} baseline preview`}
                          className="h-40 w-full object-contain rounded-xl"
                        />
                      ) : (
                        <>
                          <svg viewBox="0 0 80 110" className="w-14 h-20 text-slate-300 dark:text-slate-600 mb-2" aria-hidden="true">
                            <circle cx="40" cy="18" r="11" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 3" />
                            <path d="M22 40 C22 32 58 32 58 40 L54 74 L48 104 L32 104 L26 74 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 3" />
                          </svg>
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                            <Camera className="w-4 h-4" />
                            {view === 'front' ? 'Add front photo' : 'Add side photo (optional)'}
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        className="sr-only"
                        onChange={(e) => void handlePhotoUpload(e, view)}
                      />
                    </label>
                  );
                })}
              </div>

              {photoBusy && (
                <p className="text-xs text-slate-500 dark:text-slate-400">Processing private photo...</p>
              )}
              {roughNote && (
                <p className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-700 dark:text-slate-300">
                  {roughNote}
                </p>
              )}
            </div>
          )}

          {/* STEP 3: GOAL */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">Your main goal</h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Choose what feels most motivating right now. You can adjust this anytime.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { id: 'lose_fat', label: 'Lose fat' },
                  { id: 'build_muscle', label: 'Build muscle' },
                  { id: 'get_stronger', label: 'Get stronger' },
                  { id: 'improve_stamina', label: 'Improve stamina' },
                  { id: 'stay_active', label: 'Stay active and healthy' },
                  { id: 'improve_flexibility', label: 'Improve flexibility' },
                ]
                  .filter((g) => !(isUnder18 && g.id === 'lose_fat'))
                  .map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGoal(g.id as GoalOption)}
                      className={`p-3.5 rounded-xl border text-left text-sm font-semibold transition-colors min-h-[48px] flex items-center justify-between ${
                        goal === g.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{g.label}</span>
                      {goal === g.id && <Check className="w-4 h-4" />}
                    </button>
                  ))}
              </div>

              {!isUnder18 && (goal === 'lose_fat' || goal === 'build_muscle') && (
                <div className="grid sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Target weight ({units === 'metric' ? 'kg' : 'lb'}, optional)
                    </label>
                    <input
                      type="number"
                      value={
                        targetWeightKg
                          ? units === 'metric'
                            ? targetWeightKg
                            : Math.round(kgToLb(Number(targetWeightKg)))
                          : ''
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        if (!v) setTargetWeightKg('');
                        else setTargetWeightKg(String(units === 'metric' ? Number(v) : lbToKg(Number(v))));
                      }}
                      placeholder="Optional"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Timeframe (weeks)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={104}
                      value={timeframeWeeks}
                      onChange={(e) => setTimeframeWeeks(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
                    />
                  </div>
                </div>
              )}

              {safeRateCheck.isTooAggressive && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex flex-col gap-2">
                  <p>{safeRateCheck.message}</p>
                  <button
                    type="button"
                    onClick={() => setTimeframeWeeks(safeRateCheck.suggestedWeeks)}
                    className="self-start px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                  >
                    Use {safeRateCheck.suggestedWeeks} weeks (gentle pace)
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Daily activity level
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'mostly_sitting', label: 'Mostly sitting' },
                    { id: 'lightly_active', label: 'Lightly active' },
                    { id: 'active', label: 'Active' },
                    { id: 'very_active', label: 'Very active' },
                  ].map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setActivityLevel(act.id as ActivityLevel)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold min-h-[44px] ${
                        activityLevel === act.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: TRAINING PROFILE */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">Training & food setup</h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  We adapt every workout around your equipment, schedule, and joints.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Fitness level</span>
                  <button
                    type="button"
                    onClick={() => setShowFitnessTest((v) => !v)}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400"
                  >
                    {showFitnessTest ? 'Hide quick check' : 'Quick 30s fitness check'}
                  </button>
                </div>
                {showFitnessTest && (
                  <div className="mb-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-4 space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Estimate what you can do comfortably right now:
                    </p>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="block mb-1">Push-ups</label>
                        <input type="number" min={0} value={testPushups} onChange={(e) => setTestPushups(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono" />
                      </div>
                      <div>
                        <label className="block mb-1">Squats</label>
                        <input type="number" min={0} value={testSquats} onChange={(e) => setTestSquats(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono" />
                      </div>
                      <div>
                        <label className="block mb-1">Plank (sec)</label>
                        <input type="number" min={0} value={testPlankSec} onChange={(e) => setTestPlankSec(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono" />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRecommendLevel}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
                    >
                      Set recommended level
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {(['beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevel(lvl)}
                      className={`py-2.5 rounded-xl border text-xs font-semibold capitalize min-h-[44px] ${
                        level === lvl
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Where you work out
                </label>
                <div className="grid sm:grid-cols-3 gap-2">
                  {[
                    { id: 'home_none', label: 'Home (no equipment)' },
                    { id: 'home_dumbbells', label: 'Home (dumbbells/bands)' },
                    { id: 'gym', label: 'Gym' },
                  ].map((eq) => (
                    <button
                      key={eq.id}
                      type="button"
                      onClick={() => setEquipment(eq.id as EquipmentOption)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold min-h-[44px] ${
                        equipment === eq.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {eq.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Workout days per week ({daysPerWeek})
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    value={daysPerWeek}
                    onChange={(e) => setDaysPerWeek(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Minutes per session
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[15, 30, 45, 60].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSessionMinutes(m)}
                        className={`py-2 rounded-xl border text-xs font-mono font-semibold min-h-[40px] ${
                          sessionMinutes === m
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Any injuries or sensitive joints? (optional)
                </label>
                <div className="flex flex-wrap gap-2">
                  {['knee', 'back', 'shoulder', 'wrist'].map((inj) => {
                    const active = injuries.includes(inj);
                    return (
                      <button
                        key={inj}
                        type="button"
                        onClick={() =>
                          setInjuries((prev) =>
                            active ? prev.filter((x) => x !== inj) : [...prev, inj]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold capitalize min-h-[38px] ${
                          active
                            ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {inj}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={injuryNotes}
                  onChange={(e) => setInjuryNotes(e.target.value)}
                  placeholder="Optional note (e.g. tight lower back in mornings)"
                  className="mt-2 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Food preferences & allergies (optional)
                </label>
                <div className="flex flex-wrap gap-2">
                  {['Vegetarian', 'Vegan', 'Halal', 'Kosher', 'Dairy-free', 'Gluten-free'].map((pref) => {
                    const active = foodPreferences.includes(pref);
                    return (
                      <button
                        key={pref}
                        type="button"
                        onClick={() =>
                          setFoodPreferences((prev) =>
                            active ? prev.filter((x) => x !== pref) : [...prev, pref]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold min-h-[38px] ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {pref}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="Allergies (e.g. peanuts, shellfish)"
                  className="mt-2 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs min-h-[40px]"
                />
              </div>

              <p className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300">
                General wellness guidance, not medical advice. Check with a doctor before starting a new exercise or diet plan, especially if you have a health condition.
              </p>
            </div>
          )}

          {/* STEP 5: YOUR PLAN IS READY */}
          {step === 5 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">Your plan is ready</h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Everything adjusts gently as you check in each week.
                </p>
              </div>

              {generating ? (
                <div className="space-y-3 py-6">
                  <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  <p className="text-center text-xs text-slate-500">Building your personalized Week 1 plan...</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {!isUnder18 && builtProfile.calorieTarget ? (
                      <>
                        <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 p-3.5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Daily calories</p>
                          <p className="text-lg font-bold font-mono text-indigo-700 dark:text-indigo-300 tabular-nums">
                            {builtProfile.calorieTarget} kcal
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3.5">
                          <p className="text-xs text-slate-500 dark:text-slate-400">Protein / C / F</p>
                          <p className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                            {builtProfile.proteinTarget}g / {builtProfile.carbsTarget}g / {builtProfile.fatTarget}g
                          </p>
                        </div>
                      </>
                    ) : (
                      <div className="col-span-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 p-3.5">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Focus</p>
                        <p className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
                          Healthy movement & balanced habits
                        </p>
                      </div>
                    )}
                    <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3.5">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Water target</p>
                      <p className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                        {((builtProfile.waterTargetMl || 2200) / 1000).toFixed(1)} L
                      </p>
                    </div>
                    <div className="rounded-xl bg-orange-50 dark:bg-orange-950/30 p-3.5">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Workouts</p>
                      <p className="text-lg font-bold font-mono text-orange-600 dark:text-orange-400 tabular-nums">
                        {daysPerWeek}d · {sessionMinutes}m
                      </p>
                    </div>
                  </div>

                  {generatedPlan && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {generatedPlan.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {generatedPlan.whyChosen}
                        </p>
                      </div>
                      <div className="space-y-2">
                        {generatedPlan.days.map((d) => (
                          <div
                            key={d.dayIndex}
                            className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 flex items-center justify-between text-xs"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">{d.dayName}</span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              {d.exercises.length} exercises · {d.durationMin} min
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="mt-8 flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                {step === 5 ? 'Edit my answers' : 'Back'}
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
                >
                  Skip for now
                </button>
              )}

              {step < 5 ? (
                <button
                  type="button"
                  onClick={() => void goNext()}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold min-h-[44px]"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={generating || saving}
                  onClick={() => void handleFinish()}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold min-h-[44px] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Start my plan'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
