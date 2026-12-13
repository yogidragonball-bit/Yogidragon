import { ActivityLevel, BodyProfile, GoalOption, SexOption } from '../types';

export function getTodayDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function cmToFtIn(cm: number): { feet: number; inches: number } {
  const totalInches = cm / 2.54;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  return inches === 12 ? { feet: feet + 1, inches: 0 } : { feet, inches };
}

export function ftInToCm(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * 2.54 * 10) / 10;
}

export function kgToLb(kg: number): number {
  return Math.round(kg * 2.20462 * 10) / 10;
}

export function lbToKg(lb: number): number {
  return Math.round((lb / 2.20462) * 10) / 10;
}

export function getActivityMultiplier(level: ActivityLevel): number {
  switch (level) {
    case 'mostly_sitting':
      return 1.2;
    case 'lightly_active':
      return 1.375;
    case 'active':
      return 1.55;
    case 'very_active':
      return 1.725;
  }
}

export function getMinimumSafeCalories(sex?: SexOption): number {
  if (sex === 'female') return 1200;
  if (sex === 'male') return 1500;
  return 1350;
}

export function calculateNutritionTargets(profile: Partial<BodyProfile>): {
  calorieTarget?: number;
  proteinTarget?: number;
  carbsTarget?: number;
  fatTarget?: number;
  waterTargetMl: number;
  maintenanceCalories?: number;
  rateWarning?: string;
} {
  const weightKg = profile.weightKg || 70;
  const heightCm = profile.heightCm || 170;
  const age = profile.age || 28;
  const waterTargetMl = Math.max(1500, Math.min(4000, Math.round((weightKg * 33) / 50) * 50));

  // Under 18: no calorie targets or weight-loss advice
  if (profile.isUnder18 || age < 18) {
    return { waterTargetMl };
  }

  const sexOffset = profile.sex === 'male' ? 5 : profile.sex === 'female' ? -161 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset;
  const maintenance = Math.round(bmr * getActivityMultiplier(profile.activityLevel || 'lightly_active'));

  let adjustment = 0;
  let rateWarning: string | undefined;

  if (profile.goal === 'lose_fat') {
    if (profile.targetWeightKg && profile.timeframeWeeks && profile.targetWeightKg < weightKg) {
      const kgToLose = weightKg - profile.targetWeightKg;
      const weeklyKg = kgToLose / Math.max(1, profile.timeframeWeeks);
      if (weeklyKg > 0.5) {
        rateWarning = `A pace above 0.5 kg (1 lb) per week can feel draining. We capped your target at a gentle 0.5 kg/week pace and suggest a longer timeline of ~${Math.ceil(kgToLose / 0.5)} weeks.`;
      }
      const safeWeeklyKg = Math.min(0.5, Math.max(0.15, weeklyKg));
      adjustment = -Math.round((safeWeeklyKg * 7700) / 7);
    } else {
      adjustment = -350;
    }
  } else if (profile.goal === 'build_muscle' || profile.goal === 'get_stronger') {
    adjustment = 250;
  }

  const minSafe = getMinimumSafeCalories(profile.sex);
  const rawCalories = maintenance + adjustment;
  const calorieTarget = Math.max(minSafe, Math.min(4500, Math.round(rawCalories / 10) * 10));

  // Macro split: protein ~1.6-2.0 g/kg (bounded), fat ~28%, carbs remainder
  const proteinPerKg = profile.goal === 'build_muscle' || profile.goal === 'lose_fat' ? 1.8 : 1.5;
  const proteinTarget = Math.max(55, Math.min(240, Math.round(weightKg * proteinPerKg)));
  const fatTarget = Math.max(40, Math.round((calorieTarget * 0.28) / 9));
  const remainingCals = Math.max(200, calorieTarget - proteinTarget * 4 - fatTarget * 9);
  const carbsTarget = Math.round(remainingCals / 4);

  return {
    calorieTarget,
    proteinTarget,
    carbsTarget,
    fatTarget,
    waterTargetMl,
    maintenanceCalories: maintenance,
    rateWarning,
  };
}

export function checkSafeWeightTimeline(
  currentKg: number,
  targetKg: number | undefined,
  weeks: number | undefined,
  goal: GoalOption
): { isTooAggressive: boolean; suggestedWeeks: number; message?: string } {
  if (!targetKg || !weeks || goal !== 'lose_fat' || targetKg >= currentKg) {
    return { isTooAggressive: false, suggestedWeeks: weeks || 12 };
  }
  const delta = currentKg - targetKg;
  const rate = delta / Math.max(1, weeks);
  const suggestedWeeks = Math.max(1, Math.ceil(delta / 0.5));
  if (rate > 0.55) {
    return {
      isTooAggressive: true,
      suggestedWeeks,
      message: `Losing ${rate.toFixed(1)} kg/week is faster than the gentle 0.5 kg (1 lb)/week guide. How about ${suggestedWeeks} weeks for steady, comfortable progress?`,
    };
  }
  return { isTooAggressive: false, suggestedWeeks: weeks };
}
