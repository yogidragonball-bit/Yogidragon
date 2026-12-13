export type PlanTier = 'free';
export type SexOption = 'female' | 'male' | 'prefer_not_to_say';
export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';
export type ActivityLevel = 'mostly_sitting' | 'lightly_active' | 'active' | 'very_active';
export type EquipmentOption = 'home_none' | 'home_dumbbells' | 'gym';
export type GoalOption =
  | 'lose_fat'
  | 'build_muscle'
  | 'get_stronger'
  | 'improve_stamina'
  | 'stay_active'
  | 'improve_flexibility';

export type AppTab = 'today' | 'briefing' | 'fitness' | 'food' | 'me' | 'settings';
export type BriefingLength = '1min' | '2min' | '5min';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type EffortLevel = 'too_easy' | 'just_right' | 'too_hard';

export interface UserPreferences {
  theme: 'system' | 'light' | 'dark';
  units: 'metric' | 'imperial';
  language: string;
  notificationsEnabled: boolean;
  proactiveCoaching: boolean;
  voiceReplies: boolean;
  voiceSpeed: number;
  quietHoursStart: string; // e.g. "22:00"
  quietHoursEnd: string;   // e.g. "07:00"
  workoutReminderTime: string;
  addBackWorkoutCalories: boolean;
  briefingTopics: string[];
  briefingLength: BriefingLength;
}

export interface UsageCounters {
  dateKey: string;
  briefingCount: number;
  photoScanCount: number;
  chatCount: number;
  proactiveShownDate?: string;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName?: string;
  plan: PlanTier;
  onboardingComplete: boolean;
  usage: UsageCounters;
  preferences: UserPreferences;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BodyMeasurements {
  waistCm?: number;
  chestCm?: number;
  hipsCm?: number;
  armCm?: number;
}

export interface BodyProfile {
  userId: string;
  age: number;
  isUnder18: boolean;
  sex?: SexOption;
  heightCm?: number;
  weightKg?: number;
  targetWeightKg?: number;
  timeframeWeeks?: number;
  goal: GoalOption;
  activityLevel: ActivityLevel;
  level: FitnessLevel;
  equipment: EquipmentOption;
  daysPerWeek: number;
  sessionMinutes: number;
  injuries: string[];
  injuryNotes?: string;
  foodPreferences: string[];
  allergies?: string;
  measurements?: BodyMeasurements;
  calorieTarget?: number;
  proteinTarget?: number;
  carbsTarget?: number;
  fatTarget?: number;
  waterTargetMl?: number;
  lastCheckInAt?: string;
  updatedAt?: unknown;
}

export interface ExerciseLibraryItem {
  id: string;
  name: string;
  muscleGroup: 'Chest' | 'Back' | 'Legs' | 'Shoulders' | 'Arms' | 'Core' | 'Cardio' | 'Mobility';
  equipment: 'none' | 'dumbbells' | 'bands' | 'gym';
  difficulty: FitnessLevel;
  steps: string[];
  commonMistakes: string[];
  easierVersion: string;
  harderVersion: string;
  contraindications: string[]; // e.g. ['knee', 'back', 'shoulder']
  demoMotion: 'squat' | 'push' | 'hinge' | 'plank' | 'row' | 'cardio' | 'stretch';
  defaultReps: string;
  defaultRestSec: number;
  kcalPerMin: number;
}

export interface PlannedExercise {
  exerciseId: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  notes: string;
  weightKg?: number;
}

export interface WorkoutDay {
  dayIndex: number;
  dayName: string;
  focus: string;
  durationMin: number;
  warmUp: string[];
  exercises: PlannedExercise[];
  coolDown: string[];
  completedDates?: string[];
}

export interface WorkoutPlan {
  id?: string;
  userId: string;
  title: string;
  whyChosen: string;
  weekNumber: number;
  deloadWeek?: boolean;
  adaptationNote?: string;
  days: WorkoutDay[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkoutLog {
  id?: string;
  userId: string;
  dateKey: string;
  planId?: string;
  dayName?: string;
  exerciseId: string;
  exerciseName: string;
  reps: number;
  weightKg: number;
  effort: EffortLevel;
  durationSec?: number;
  caloriesBurned?: number;
  rating?: number;
  steps?: number;
  createdAt?: unknown;
}

export interface FoodItemEstimate {
  name: string;
  portion: string;
  grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number;
  sugar_g?: number;
  confidence: number;
}

export interface FoodLog {
  id?: string;
  userId: string;
  dateKey: string;
  mealType: MealType;
  items: FoodItemEstimate[];
  totalCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: 'photo' | 'barcode' | 'text' | 'manual' | 'chat';
  notes?: string;
  nutriScore?: string;
  createdAt?: unknown;
}

export interface WaterLog {
  userId: string;
  dateKey: string;
  ml: number;
  targetMl: number;
  updatedAt?: unknown;
}

export interface HabitItem {
  id: string;
  userId: string;
  name: string;
  category?: string;
  target: number;
  unit: string;
  streak: number;
  completedDates: string[];
  reminderTime?: string;
  paused: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CheckInEntry {
  id?: string;
  userId: string;
  dateKey: string;
  type: 'daily' | 'weekly';
  energy?: number;
  sleep?: number;
  mood?: number;
  weightKg?: number;
  measurements?: BodyMeasurements;
  notes?: string;
  whatChanged?: string;
  createdAt?: unknown;
}

export interface ProgressPhoto {
  id: string;
  userId: string;
  view: 'front' | 'side';
  dateKey: string;
  imageData: string;
  roughEstimateNote?: string;
  weightKg?: number;
  createdAt?: unknown;
}

export interface BriefingSource {
  name: string;
  url: string;
  title?: string;
}

export interface BriefingSection {
  id: string;
  topic: string;
  headline: string;
  bullets: string[];
  whyItMatters: string;
  sourceName: string;
  sourceUrl: string;
}

export interface DailyBriefing {
  userId: string;
  dateKey: string;
  length: BriefingLength;
  topics: string[];
  intro: string;
  sections: BriefingSection[];
  sources: BriefingSource[];
  motivationalNote?: string;
  savedArticleIds?: string[];
  highlightedIds?: string[];
  createdAt?: unknown;
}

export interface ChatRichCard {
  type: 'workout' | 'meal' | 'news' | 'progress';
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
}

export interface ChatPendingAction {
  id: string;
  toolName: string;
  summary: string;
  args: Record<string, unknown>;
  status: 'pending' | 'confirmed' | 'cancelled' | 'undone';
}

export interface ChatMessage {
  id: string;
  userId: string;
  chatId: string;
  role: 'user' | 'model';
  content: string;
  screenContext?: string;
  cards?: ChatRichCard[];
  sources?: string[];
  pendingAction?: ChatPendingAction;
  feedback?: 'up' | 'down' | string;
  createdAtIso?: string;
  createdAt?: unknown;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  lastMessagePreview?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DigiMemory {
  id: string;
  userId: string;
  key: string;
  value: string;
  category: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScreenContextPayload {
  currentScreen: AppTab | 'workout_mode';
  selectedItem: string | null;
  selectedItemData?: Record<string, unknown>;
}
