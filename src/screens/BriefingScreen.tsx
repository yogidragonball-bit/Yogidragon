import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Highlighter,
  Link2,
  MessageCircle,
  Pause,
  Play,
  RefreshCw,
  Share2,
  Square,
} from 'lucide-react';
import {
  BodyProfile,
  BriefingLength,
  BriefingSection,
  DailyBriefing,
  FoodLog,
  WorkoutPlan,
} from '../types';
import { generateBriefingApi } from '../services/api';
import { saveDailyBriefing } from '../services/dataService';
import { getTodayDateKey } from '../utils/nutrition';

interface BriefingScreenProps {
  userId: string;
  profile: BodyProfile;
  briefing: DailyBriefing | null;
  topics: string[];
  length: BriefingLength;
  workoutPlan: WorkoutPlan | null;
  foodLogs: FoodLog[];
  onBriefingUpdated: (b: DailyBriefing) => void;
  onUpdateTopicsAndLength: (topics: string[], length: BriefingLength) => void;
  onIncrementUsage: () => void;
  onSelectArticleForDigi: (section: BriefingSection) => void;
}

const ALL_TOPICS = [
  'World News',
  'Technology',
  'Health & Science',
  'Business & Finance',
  'Climate & Energy',
  'Sports',
  'Productivity',
  'Culture',
];

export const BriefingScreen: React.FC<BriefingScreenProps> = ({
  userId,
  profile,
  briefing,
  topics,
  length,
  workoutPlan,
  foodLogs,
  onBriefingUpdated,
  onUpdateTopicsAndLength,
  onIncrementUsage,
  onSelectArticleForDigi,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customText, setCustomText] = useState('');
  const [showCustomSource, setShowCustomSource] = useState(false);
  const [extraArticleNotes, setExtraArticleNotes] = useState<Record<string, { label: string; text: string }>>({});
  const [busySectionId, setBusySectionId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [shareToast, setShareToast] = useState('');

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const caloriesEaten = foodLogs.reduce((s, f) => s + (f.totalCalories || 0), 0);
  const caloriesLeft = Math.max(0, (profile.calorieTarget || 2000) - caloriesEaten);

  const handleGenerate = async (targetLength = length, targetTopics = topics) => {
    setLoading(true);
    setError('');
    try {
      const todayKey = getTodayDateKey();
      const result = await generateBriefingApi({
        topics: targetTopics,
        length: targetLength,
        customUrls: customUrl.trim() ? [customUrl.trim()] : [],
        customText: customText.trim() || undefined,
        today: todayKey,
      });

      const nextBriefing: DailyBriefing = {
        userId,
        dateKey: todayKey,
        length: targetLength,
        topics: targetTopics,
        intro: result.intro,
        sections: result.sections,
        sources: result.sources,
        motivationalNote: result.motivationalNote,
        savedArticleIds: briefing?.savedArticleIds || [],
        highlightedIds: briefing?.highlightedIds || [],
      };
      await saveDailyBriefing(userId, nextBriefing);
      onBriefingUpdated(nextBriefing);
      onIncrementUsage();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch briefing right now.');
    } finally {
      setLoading(false);
    }
  };

  const toggleTopic = (t: string) => {
    const exists = topics.includes(t);
    const next = exists ? topics.filter((x) => x !== t) : [...topics, t];
    if (next.length === 0) return;
    setError('');
    onUpdateTopicsAndLength(next, length);
  };

  const toggleAudio = () => {
    if (!briefing || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const script = [
      briefing.intro,
      ...briefing.sections.map(
        (s) => `${s.topic}. ${s.headline}. ${s.bullets.join('. ')}. Why it matters: ${s.whyItMatters}`
      ),
      briefing.motivationalNote || '',
    ].join(' ');
    const utter = new SpeechSynthesisUtterance(script);
    utter.rate = speechRate;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setIsSpeaking(true);
  };

  const stopAudio = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const handleToggleSave = async (secId: string) => {
    if (!briefing) return;
    const saved = briefing.savedArticleIds || [];
    const nextSaved = saved.includes(secId) ? saved.filter((x) => x !== secId) : [...saved, secId];
    const updated = { ...briefing, savedArticleIds: nextSaved };
    onBriefingUpdated(updated);
    await saveDailyBriefing(userId, updated);
  };

  const handleToggleHighlight = async (secId: string) => {
    if (!briefing) return;
    const hl = briefing.highlightedIds || [];
    const nextHl = hl.includes(secId) ? hl.filter((x) => x !== secId) : [...hl, secId];
    const updated = { ...briefing, highlightedIds: nextHl };
    onBriefingUpdated(updated);
    await saveDailyBriefing(userId, updated);
  };

  const handleShare = async (sec: BriefingSection) => {
    const shareText = `${sec.headline} (${sec.sourceName}): ${sec.sourceUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: sec.headline, text: sec.whyItMatters, url: sec.sourceUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(shareText);
    setShareToast('Copied link to clipboard');
    setTimeout(() => setShareToast(''), 2500);
  };

  const handleTransform = async (sec: BriefingSection, mode: 'explain_simply' | 'go_deeper') => {
    setBusySectionId(sec.id);
    try {
      const content = `${sec.headline}\n${sec.bullets.join('\n')}\n${sec.whyItMatters}\nSource: ${sec.sourceName}`;
      const res = await generateBriefingApi({
        topics,
        length,
        mode,
        articleContent: content,
      });
      setExtraArticleNotes((prev) => ({
        ...prev,
        [sec.id]: {
          label: mode === 'explain_simply' ? 'Explained simply' : 'Deeper context',
          text: res.text,
        },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load extra summary.');
    } finally {
      setBusySectionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Today's Plan bar */}
      <div className="rounded-2xl bg-indigo-600 text-white p-5 shadow-sm space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-100">
          <span>Today’s plan · Workout: {workoutPlan?.days?.[0]?.dayName || 'Ready'}</span>
          {!profile.isUnder18 && (
            <span className="font-mono tabular-nums">{caloriesLeft} kcal left today</span>
          )}
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold">Your Daily Briefing</h1>
        <p className="text-sm text-indigo-100">
          {briefing?.motivationalNote || 'A calm 2-minute overview with verified sources, no endless scrolling.'}
        </p>
      </div>

      {/* Controls: Length, Topics, Audio */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(['1min', '2min', '5min'] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => onUpdateTopicsAndLength(topics, len)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
                  length === len
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {len === '1min' ? '1 min' : len === '2min' ? '2 min' : '5 min'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {briefing && (
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1">
                <button
                  type="button"
                  onClick={toggleAudio}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 min-h-[36px]"
                >
                  {isSpeaking ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isSpeaking ? 'Pause' : 'Listen'}
                </button>
                {isSpeaking && (
                  <button
                    type="button"
                    onClick={stopAudio}
                    aria-label="Stop audio"
                    className="p-1 text-slate-500 hover:text-red-500"
                  >
                    <Square className="w-3 h-3" />
                  </button>
                )}
                <select
                  aria-label="Playback speed"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  className="bg-transparent text-xs font-mono text-slate-600 dark:text-slate-300"
                >
                  {[0.8, 1.0, 1.2, 1.5].map((r) => (
                    <option key={r} value={r}>
                      {r}x
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowCustomSource((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold min-h-[40px]"
            >
              <Link2 className="w-3.5 h-3.5" />
              Add link / text
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold min-h-[40px] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {briefing ? 'Refresh' : 'Generate briefing'}
            </button>
          </div>
        </div>

        {/* Topics */}
        <div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Topics ({topics.length} selected)</span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              All topics unlocked · Free
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {ALL_TOPICS.map((t) => {
              const active = topics.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleTopic(t)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors min-h-[36px] ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom URL / Newsletter */}
        {showCustomSource && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="Paste an article URL (https://...)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs min-h-[40px]"
            />
            <textarea
              rows={2}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Or paste newsletter text to summarize..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs"
            />
          </div>
        )}
      </div>

      {shareToast && (
        <div className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-semibold">
          {shareToast}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-4 flex items-center justify-between gap-3">
          <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !briefing && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Ready for your morning briefing</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Pick your topics above and tap Generate briefing for a grounded summary with source links.
          </p>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold min-h-[44px]"
          >
            Generate my 2-minute briefing
          </button>
        </div>
      )}

      {/* Briefing Sections */}
      {!loading && briefing && (
        <div className="space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300 px-1">{briefing.intro}</p>

          {briefing.sections.map((sec) => {
            const isSaved = briefing.savedArticleIds?.includes(sec.id);
            const isHighlighted = briefing.highlightedIds?.includes(sec.id);
            const extra = extraArticleNotes[sec.id];
            return (
              <article
                key={sec.id}
                className={`rounded-2xl border p-5 shadow-sm transition-colors ${
                  isHighlighted
                    ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {sec.topic} ·{' '}
                    <a
                      href={sec.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      {sec.sourceName}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleToggleSave(sec.id)}
                      aria-label="Save article"
                      className={`p-2 rounded-lg min-h-[36px] min-w-[36px] flex items-center justify-center ${
                        isSaved ? 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleHighlight(sec.id)}
                      aria-label="Highlight article"
                      className={`p-2 rounded-lg min-h-[36px] min-w-[36px] flex items-center justify-center ${
                        isHighlighted ? 'text-amber-600 bg-amber-100 dark:bg-amber-950/50' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Highlighter className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShare(sec)}
                      aria-label="Share article"
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">{sec.headline}</h2>

                <ul className="mt-3 space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                  {sec.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>

                <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">Why it matters:</strong> {sec.whyItMatters}
                </p>

                {extra && (
                  <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                    <p className="font-bold text-indigo-600 dark:text-indigo-400">{extra.label}</p>
                    <p className="whitespace-pre-line">{extra.text}</p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busySectionId === sec.id}
                    onClick={() => void handleTransform(sec, 'explain_simply')}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold min-h-[36px]"
                  >
                    Explain simply
                  </button>
                  <button
                    type="button"
                    disabled={busySectionId === sec.id}
                    onClick={() => void handleTransform(sec, 'go_deeper')}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold min-h-[36px]"
                  >
                    Go deeper
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectArticleForDigi(sec)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold min-h-[36px]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Ask Digi about this
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
