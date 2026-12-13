import React, { useMemo, useState } from 'react';
import {
  Camera,
  Copy,
  Droplets,
  MessageCircle,
  Mic,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  BodyProfile,
  FoodItemEstimate,
  FoodLog,
  MealType,
  WaterLog,
} from '../types';
import { analyzeFoodPhotoApi, lookupBarcodeApi, parseFoodTextApi } from '../services/api';
import { addFoodLog, deleteFoodLog } from '../services/dataService';
import { getTodayDateKey } from '../utils/nutrition';

interface FoodScreenProps {
  userId: string;
  profile: BodyProfile;
  foodLogs: FoodLog[];
  allFoodLogs: FoodLog[];
  waterLog: WaterLog;
  addBackWorkoutCalories: boolean;
  workoutCaloriesToday: number;
  isOnline: boolean;
  onFoodAdded: (log: FoodLog) => void;
  onFoodDeleted: (id: string) => void;
  onAddWater: (ml: number) => void;
  onToggleAddBackCalories: () => void;
  onIncrementPhotoScan: () => void;
  onSelectFoodForDigi: (summary: string) => void;
}

export const FoodScreen: React.FC<FoodScreenProps> = ({
  userId,
  profile,
  foodLogs,
  allFoodLogs,
  waterLog,
  addBackWorkoutCalories,
  workoutCaloriesToday,
  isOnline,
  onFoodAdded,
  onFoodDeleted,
  onAddWater,
  onToggleAddBackCalories,
  onIncrementPhotoScan,
  onSelectFoodForDigi,
}) => {
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [inputMode, setInputMode] = useState<'photo' | 'barcode' | 'text' | 'restaurant' | 'manual'>('photo');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  // Editable scan/draft items
  const [draftItems, setDraftItems] = useState<FoodItemEstimate[]>([]);
  const [draftNotes, setDraftNotes] = useState('');
  const [followUpQ, setFollowUpQ] = useState<string | null>(null);
  const [extraPhotoContext, setExtraPhotoContext] = useState('');
  const [lastPhotoBase64, setLastPhotoBase64] = useState<string | null>(null);
  const [draftSource, setDraftSource] = useState<FoodLog['source']>('photo');
  const [draftNutriScore, setDraftNutriScore] = useState<string | undefined>(undefined);

  // Inputs
  const [barcodeInput, setBarcodeInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualCal, setManualCal] = useState(250);
  const [manualProt, setManualProt] = useState(15);
  const [manualCarb, setManualCarb] = useState(25);
  const [manualFat, setManualFat] = useState(8);
  const [listeningVoice, setListeningVoice] = useState(false);

  // Smart meal ideas
  const [mealIdeas, setMealIdeas] = useState<Array<{ title: string; calories: number; protein_g: number; carbs_g: number; fat_g: number; description: string }>>([]);
  const [groceryList, setGroceryList] = useState<string[]>([]);
  const [loadingIdeas, setLoadingIdeas] = useState(false);

  const eatenCalories = foodLogs.reduce((s, f) => s + (f.totalCalories || 0), 0);
  const eatenProtein = Math.round(foodLogs.reduce((s, f) => s + (f.proteinG || 0), 0));
  const eatenCarbs = Math.round(foodLogs.reduce((s, f) => s + (f.carbsG || 0), 0));
  const eatenFat = Math.round(foodLogs.reduce((s, f) => s + (f.fatG || 0), 0));

  const baseGoal = profile.calorieTarget || 2000;
  const effectiveGoal = baseGoal + (addBackWorkoutCalories ? workoutCaloriesToday : 0);
  const caloriesLeft = Math.max(0, effectiveGoal - eatenCalories);
  const proteinLeft = Math.max(0, (profile.proteinTarget || 110) - eatenProtein);

  // Safety check for very low intake patterns
  const showLowIntakeSupport = !profile.isUnder18 && foodLogs.length >= 2 && eatenCalories > 0 && eatenCalories < 900;

  const weeklyNutrition = useMemo(() => {
    const byDate: Record<string, { cal: number; prot: number }> = {};
    allFoodLogs.forEach((f) => {
      byDate[f.dateKey] = byDate[f.dateKey] || { cal: 0, prot: 0 };
      byDate[f.dateKey].cal += f.totalCalories || 0;
      byDate[f.dateKey].prot += f.proteinG || 0;
    });
    const days = Object.values(byDate);
    if (days.length === 0) return { avgCal: 0, avgProt: 0 };
    return {
      avgCal: Math.round(days.reduce((s, d) => s + d.cal, 0) / days.length),
      avgProt: Math.round(days.reduce((s, d) => s + d.prot, 0) / days.length),
    };
  }, [allFoodLogs]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setError('');
    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setLastPhotoBase64(base64);
      const res = await analyzeFoodPhotoApi({ imageBase64: base64, mimeType: file.type || 'image/jpeg' });
      setDraftItems(res.items || []);
      setDraftNotes(res.notes || '');
      setFollowUpQ(res.follow_up_question || null);
      setDraftSource('photo');
      setDraftNutriScore(undefined);
      onIncrementPhotoScan();
      if (res.items?.length) {
        onSelectFoodForDigi(`Scanned meal: ${res.items.map((i) => `${i.name} (${i.calories} kcal)`).join(', ')}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo scan failed. Please try again.');
    } finally {
      setScanning(false);
    }
  };

  const handleRefinePhoto = async () => {
    if (!lastPhotoBase64 || !extraPhotoContext.trim()) return;
    setScanning(true);
    setError('');
    try {
      const res = await analyzeFoodPhotoApi({
        imageBase64: lastPhotoBase64,
        mimeType: 'image/jpeg',
        extraContext: extraPhotoContext.trim(),
      });
      setDraftItems(res.items || []);
      setDraftNotes(res.notes || '');
      setFollowUpQ(res.follow_up_question || null);
      setExtraPhotoContext('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refine scan.');
    } finally {
      setScanning(false);
    }
  };

  const handleBarcodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;
    setScanning(true);
    setError('');
    try {
      const item = await lookupBarcodeApi(barcodeInput.trim());
      setDraftItems([
        {
          name: item.brand ? `${item.name} (${item.brand})` : item.name,
          portion: item.portion,
          grams: item.grams,
          calories: item.calories,
          protein_g: item.protein_g,
          carbs_g: item.carbs_g,
          fat_g: item.fat_g,
          confidence: 0.95,
        },
      ]);
      setDraftNotes(`Open Food Facts barcode ${item.code}`);
      setDraftNutriScore(item.nutriScore);
      setDraftSource('barcode');
      setFollowUpQ(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Barcode lookup failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleTextFoodParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    setScanning(true);
    setError('');
    try {
      const res = await parseFoodTextApi({
        text: textInput.trim(),
        mode: inputMode === 'restaurant' ? 'restaurant' : 'log',
      });
      setDraftItems(res.items || []);
      setDraftNotes(res.notes || '');
      setDraftSource('text');
      setDraftNutriScore(undefined);
      setFollowUpQ(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse meal description.');
    } finally {
      setScanning(false);
    }
  };

  const handleVoiceFoodInput = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    const rec = new (SpeechRec as new () => {
      lang: string;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
    })();
    rec.lang = 'en-US';
    rec.onresult = (e) => setTextInput(e.results[0][0].transcript);
    rec.onend = () => setListeningVoice(false);
    setListeningVoice(true);
    rec.start();
  };

  const scaleDraftPortion = (idx: number, newGrams: number) => {
    setDraftItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx || !item.grams || item.grams <= 0) return item;
        const factor = newGrams / item.grams;
        return {
          ...item,
          grams: Math.round(newGrams),
          portion: `${Math.round(newGrams)}g`,
          calories: Math.round(item.calories * factor),
          protein_g: Math.round(item.protein_g * factor * 10) / 10,
          carbs_g: Math.round(item.carbs_g * factor * 10) / 10,
          fat_g: Math.round(item.fat_g * factor * 10) / 10,
        };
      })
    );
  };

  const handleSaveDraftToMeal = async () => {
    if (draftItems.length === 0) return;
    const totalCalories = Math.round(draftItems.reduce((s, i) => s + (i.calories || 0), 0));
    const proteinG = Math.round(draftItems.reduce((s, i) => s + (i.protein_g || 0), 0));
    const carbsG = Math.round(draftItems.reduce((s, i) => s + (i.carbs_g || 0), 0));
    const fatG = Math.round(draftItems.reduce((s, i) => s + (i.fat_g || 0), 0));

    const saved = await addFoodLog(
      userId,
      {
        dateKey: getTodayDateKey(),
        mealType,
        items: draftItems,
        totalCalories,
        proteinG,
        carbsG,
        fatG,
        source: draftSource,
        notes: draftNotes,
        nutriScore: draftNutriScore,
      },
      isOnline
    );
    onFoodAdded(saved);
    setDraftItems([]);
    setDraftNotes('');
    setFollowUpQ(null);
    setTextInput('');
    setBarcodeInput('');
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    const saved = await addFoodLog(
      userId,
      {
        dateKey: getTodayDateKey(),
        mealType,
        items: [
          {
            name: manualName.trim(),
            portion: '1 serving',
            grams: 100,
            calories: manualCal,
            protein_g: manualProt,
            carbs_g: manualCarb,
            fat_g: manualFat,
            confidence: 1,
          },
        ],
        totalCalories: manualCal,
        proteinG: manualProt,
        carbsG: manualCarb,
        fatG: manualFat,
        source: 'manual',
      },
      isOnline
    );
    onFoodAdded(saved);
    setManualName('');
  };

  const handleCopyYesterday = async () => {
    const todayKey = getTodayDateKey();
    const yesterday = allFoodLogs.find((f) => f.dateKey !== todayKey);
    if (!yesterday) {
      setError('No earlier meal found yet to copy.');
      return;
    }
    const saved = await addFoodLog(
      userId,
      {
        dateKey: todayKey,
        mealType: yesterday.mealType,
        items: yesterday.items,
        totalCalories: yesterday.totalCalories,
        proteinG: yesterday.proteinG,
        carbsG: yesterday.carbsG,
        fatG: yesterday.fatG,
        source: 'manual',
        notes: 'Copied from earlier meal',
      },
      isOnline
    );
    onFoodAdded(saved);
  };

  const handleFetchMealIdeas = async () => {
    setLoadingIdeas(true);
    setError('');
    try {
      const res = await parseFoodTextApi({
        mode: 'suggest',
        profileSummary: `Preferences: ${profile.foodPreferences.join(', ') || 'none'}. Allergies: ${profile.allergies || 'none'}.`,
        remaining: { calories: caloriesLeft, proteinG: proteinLeft },
      });
      setMealIdeas(res.ideas || []);
      setGroceryList(res.groceryList || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch meal ideas.');
    } finally {
      setLoadingIdeas(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    await deleteFoodLog(userId, id);
    onFoodDeleted(id);
  };

  const circumference = 2 * Math.PI * 36;
  const ratio = Math.min(1, eatenCalories / Math.max(1, effectiveGoal));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Food & Calorie Scanner</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unlimited photo scans, barcode lookups & text logging · 100% free
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyYesterday()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold min-h-[40px]"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy recent meal
        </button>
      </div>

      {/* Daily Goal Ring & Macros */}
      {!profile.isUnder18 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm grid md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-5 flex items-center gap-4">
            <svg viewBox="0 0 88 88" className="w-24 h-24 shrink-0">
              <circle cx="44" cy="44" r="36" fill="none" stroke="currentColor" strokeWidth="8" className="text-slate-100 dark:text-slate-800" />
              <circle
                cx="44"
                cy="44"
                r="36"
                fill="none"
                stroke="#4F46E5"
                strokeWidth="8"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - ratio)}
                strokeLinecap="round"
                transform="rotate(-90 44 44)"
              />
              <text x="44" y="42" textAnchor="middle" className="fill-slate-900 dark:fill-white text-sm font-bold font-mono">
                {caloriesLeft}
              </text>
              <text x="44" y="56" textAnchor="middle" className="fill-slate-500 text-[9px]">
                kcal left
              </text>
            </svg>
            <div>
              <p className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                {effectiveGoal} kcal goal · {eatenCalories} eaten
              </p>
              <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addBackWorkoutCalories}
                  onChange={onToggleAddBackCalories}
                />
                Add back workout calories ({workoutCaloriesToday} kcal)
              </label>
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-3 gap-3">
            {[
              { label: 'Protein', val: eatenProtein, target: profile.proteinTarget || 110, color: 'bg-indigo-600' },
              { label: 'Carbs', val: eatenCarbs, target: profile.carbsTarget || 200, color: 'bg-orange-500' },
              { label: 'Fat', val: eatenFat, target: profile.fatTarget || 60, color: 'bg-emerald-500' },
            ].map((m) => (
              <div key={m.label} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">{m.label}</p>
                <p className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {m.val}g / {m.target}g
                </p>
                <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full ${m.color}`}
                    style={{ width: `${Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showLowIntakeSupport && (
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 p-4 text-xs text-indigo-900 dark:text-indigo-200">
          Your logged intake today is quite low. Remember to nourish yourself adequately — if you ever feel stuck around food or nutrition goals, talking with a doctor or registered dietitian is always a helpful step.
        </div>
      )}

      {/* Logger Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {([
              { id: 'photo', label: 'Photo scan' },
              { id: 'barcode', label: 'Barcode' },
              { id: 'text', label: 'Text / Voice' },
              { id: 'restaurant', label: 'Restaurant' },
              { id: 'manual', label: 'Manual' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setInputMode(m.id);
                  setError('');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
                  inputMode === m.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Select meal"
            value={mealType}
            onChange={(e) => setMealType(e.target.value as MealType)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold capitalize min-h-[40px]"
          >
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </select>
        </div>

        {/* Photo Mode */}
        {inputMode === 'photo' && (
          <div className="space-y-3">
            <label className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 p-6 flex flex-col items-center justify-center text-center gap-2 bg-slate-50 dark:bg-slate-800/40">
              <Camera className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {scanning ? 'Analyzing plate...' : 'Take or upload a food photo'}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Supports multi-item plates, drinks, and mixed bowls
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => void handlePhotoSelect(e)}
              />
            </label>
          </div>
        )}

        {/* Barcode Mode */}
        {inputMode === 'barcode' && (
          <form onSubmit={handleBarcodeLookup} className="flex gap-2">
            <input
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Enter barcode (e.g. 3017620422003 or 5449000000996)"
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
            />
            <button
              type="submit"
              disabled={scanning}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold min-h-[44px]"
            >
              <QrCode className="w-4 h-4" />
              {scanning ? 'Looking up...' : 'Lookup'}
            </button>
          </form>
        )}

        {/* Text / Voice / Restaurant Mode */}
        {(inputMode === 'text' || inputMode === 'restaurant') && (
          <form onSubmit={handleTextFoodParse} className="flex gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                inputMode === 'restaurant'
                  ? 'Type a restaurant menu item (e.g. Chicken burrito bowl with guac)'
                  : 'e.g. 2 eggs and 2 slices of toast with butter'
              }
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <button
              type="button"
              onClick={handleVoiceFoodInput}
              aria-label="Voice food entry"
              className={`px-3 rounded-xl border min-h-[44px] flex items-center justify-center ${
                listeningVoice ? 'bg-orange-500 text-white border-orange-500' : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <Mic className="w-4 h-4" />
            </button>
            <button
              type="submit"
              disabled={scanning}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold min-h-[44px]"
            >
              {scanning ? 'Parsing...' : 'Estimate'}
            </button>
          </form>
        )}

        {/* Manual Mode */}
        {inputMode === 'manual' && (
          <form onSubmit={handleSaveManual} className="grid sm:grid-cols-6 gap-2.5 items-end">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">Food name</label>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Greek yogurt & berries"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">kcal</label>
              <input type="number" value={manualCal} onChange={(e) => setManualCal(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono min-h-[40px]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Protein (g)</label>
              <input type="number" value={manualProt} onChange={(e) => setManualProt(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono min-h-[40px]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Carbs (g)</label>
              <input type="number" value={manualCarb} onChange={(e) => setManualCarb(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono min-h-[40px]" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold min-h-[40px]">
              Add
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        {/* Draft Items Review & Edit */}
        {draftItems.length > 0 && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Review & adjust items {draftNutriScore ? `· Nutri-Score ${draftNutriScore}` : ''}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Estimates only. Photos can’t show hidden ingredients or exact portions.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    { name: 'Added sauce / oil', portion: '1 tbsp', grams: 15, calories: 100, protein_g: 0, carbs_g: 1, fat_g: 11, confidence: 1 },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400"
              >
                <Plus className="w-3.5 h-3.5" />
                Add missing item
              </button>
            </div>

            {followUpQ && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3 space-y-2">
                <p className="text-xs font-medium text-amber-900 dark:text-amber-200">{followUpQ}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={extraPhotoContext}
                    onChange={(e) => setExtraPhotoContext(e.target.value)}
                    placeholder="Reply (e.g. large bowl, cooked in olive oil)"
                    className="flex-1 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRefinePhoto()}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                  >
                    Refine
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {draftItems.map((item, idx) => (
                <div key={idx} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="text-sm font-semibold bg-transparent border-b border-transparent focus:border-indigo-500 outline-none flex-1"
                    />
                    <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {item.calories} kcal
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove item"
                      className="text-slate-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>{item.portion}</span>
                    <input
                      type="range"
                      min={Math.max(10, Math.round((item.grams || 100) * 0.4))}
                      max={Math.round((item.grams || 100) * 2.2)}
                      value={item.grams || 100}
                      onChange={(e) => scaleDraftPortion(idx, Number(e.target.value))}
                      className="w-28 accent-indigo-600"
                      aria-label="Adjust grams"
                    />
                    <span className="font-mono tabular-nums">
                      {item.grams}g · P {item.protein_g}g · C {item.carbs_g}g · F {item.fat_g}g · {Math.round((item.confidence || 0.8) * 100)}% conf.
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleSaveDraftToMeal()}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold capitalize min-h-[44px]"
            >
              Add to {mealType}
            </button>
          </div>
        )}
      </div>

      {/* Smart Meal Suggestions */}
      {!profile.isUnder18 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Smart meal ideas</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                You have <span className="font-mono font-semibold">{caloriesLeft} kcal</span> and{' '}
                <span className="font-mono font-semibold">{proteinLeft}g protein</span> left today.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingIdeas}
                onClick={() => void handleFetchMealIdeas()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold min-h-[40px]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {loadingIdeas ? 'Thinking...' : 'Get 3 ideas & grocery list'}
              </button>
            </div>
          </div>

          {mealIdeas.length > 0 && (
            <div className="grid sm:grid-cols-3 gap-3 pt-2">
              {mealIdeas.map((idea, i) => (
                <div key={i} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white">{idea.title}</p>
                  <p className="font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {idea.calories} kcal · {idea.protein_g}g protein
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">{idea.description}</p>
                </div>
              ))}
            </div>
          )}
          {groceryList.length > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
              <strong>Simple grocery list:</strong> {groceryList.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Daily Meals List & Water + Weekly Nutrition Report */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Today’s meals</h2>
          {foodLogs.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              No meals logged today yet. Snap a photo, scan a barcode, or type what you ate above.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {foodLogs.map((log) => (
                <div key={log.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold capitalize text-indigo-600 dark:text-indigo-400">
                      {log.mealType} · {log.source}
                      {log.nutriScore ? ` · Nutri-Score ${log.nutriScore}` : ''}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {log.items.map((i) => i.name).join(', ')}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {log.totalCalories} kcal · P {log.proteinG}g · C {log.carbsG}g · F {log.fatG}g
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectFoodForDigi(`${log.mealType}: ${log.items.map((i) => i.name).join(', ')} (${log.totalCalories} kcal)`)
                      }
                      aria-label="Ask Digi about this meal"
                      className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    {log.id && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteLog(log.id!)}
                        aria-label="Delete meal"
                        className="p-2 rounded-lg text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Droplets className="w-5 h-5 text-sky-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Hydration</h3>
            </div>
            <p className="text-lg font-extrabold font-mono text-slate-900 dark:text-white tabular-nums">
              {waterLog.ml} / {waterLog.targetMl} ml
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => onAddWater(250)} className="flex-1 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-xs font-semibold min-h-[40px]">
                +250 ml
              </button>
              <button type="button" onClick={() => onAddWater(500)} className="flex-1 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-xs font-semibold min-h-[40px]">
                +500 ml
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-2">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-emerald-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Weekly nutrition summary</h3>
            </div>
            <p className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
              Avg {weeklyNutrition.avgCal || eatenCalories} kcal/day · {weeklyNutrition.avgProt || eatenProtein}g protein/day
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Friendly tip: pairing protein with breakfast keeps afternoon energy steadier.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
