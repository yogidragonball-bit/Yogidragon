import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  Dumbbell,
  Headphones,
  Menu,
  MessageCircle,
  Moon,
  Newspaper,
  QrCode,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface LandingPageProps {
  isLoggedIn: boolean;
  onStartFree: () => void;
  onLogin: () => void;
  onGoToApp: () => void;
  onToggleTheme: () => void;
}

const FAQS = [
  {
    q: 'Is it really free?',
    a: 'Yes. Ultimate Health is 100% free with no subscriptions or paid tiers. You get full access to your daily briefing and audio player, adaptive fitness plans, food photo and barcode calorie scanning, habit tracking, progress charts, and your Digi coach. No credit card is ever required.',
  },
  {
    q: 'Are my photos and health data private?',
    a: 'Your progress photos, body measurements, food diary, and chat history are stored strictly under your private user account and are never public or shared with anyone. You can export your data or delete your photos, chats, and account at any time in Settings.',
  },
  {
    q: 'How accurate is the calorie scanner?',
    a: 'Food photo estimates give a helpful ballpark by identifying visible ingredients and typical portions, and you can adjust grams or add hidden oils and sauces before saving. For packaged items, barcode scanning pulls nutrition data directly from Open Food Facts.',
  },
  {
    q: 'Is this medical advice?',
    a: 'No. Ultimate Health provides general wellness, fitness, and nutrition guidance only. It is not medical advice, and Digi is not a doctor, dietitian, or physical therapist. Always check with a qualified professional before starting a new program or if you feel pain or have health conditions.',
  },
  {
    q: 'Does it work on my phone?',
    a: 'Yes. Ultimate Health is a responsive, mobile-first Progressive Web App (PWA) you can install right onto your iPhone, Android, tablet, or laptop home screen. It even queues your habit checks and workout logs offline and syncs when you reconnect.',
  },
  {
    q: 'Which languages are supported?',
    a: 'The interface is in English, and you can choose your preferred briefing and coaching language inside Settings so Digi and your daily briefing adapt to you.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  isLoggedIn,
  onStartFree,
  onLogin,
  onGoToApp,
  onToggleTheme,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [infoModal, setInfoModal] = useState<'terms' | 'privacy' | 'contact' | null>(null);

  const primaryAction = isLoggedIn ? onGoToApp : onStartFree;
  const primaryLabel = isLoggedIn ? 'Go to app' : 'Start free';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-0">
      {/* Header: clean 3-zone top bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white text-xs font-bold">
              UH
            </span>
            Ultimate Health
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#faq" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle light and dark theme"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Sun className="w-4 h-4 hidden dark:block" />
              <Moon className="w-4 h-4 block dark:hidden" />
            </button>
            <PWAInstallButton compact />
            {!isLoggedIn && (
              <button
                type="button"
                onClick={onLogin}
                className="px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
              >
                Log in
              </button>
            )}
            <button
              type="button"
              onClick={primaryAction}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors min-h-[44px] whitespace-nowrap shrink-0"
            >
              {primaryLabel}
            </button>
          </div>

          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Sun className="w-4 h-4 hidden dark:block" />
              <Moon className="w-4 h-4 block dark:hidden" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
              className="p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 space-y-2">
            {['#features', '#how-it-works', '#faq'].map((href, idx) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 px-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {['Features', 'How it works', 'FAQ'][idx]}
              </a>
            ))}
            <div className="pt-2 flex flex-col gap-2">
              {!isLoggedIn && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogin();
                  }}
                  className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold min-h-[44px]"
                >
                  Log in
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  primaryAction();
                }}
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold min-h-[44px]"
              >
                {primaryLabel}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 1. Hero */}
      <section id="top" className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
              Ultimate Health · Your day, in 2 minutes
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08] [text-wrap:balance]">
              Your whole day, in one free app.
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              A 2-minute morning briefing, an AI trainer that adapts to your body and progress, a calorie scanner, and a coach that keeps you on track.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={primaryAction}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-base shadow-sm transition-colors min-h-[48px] whitespace-nowrap"
              >
                {primaryLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-base transition-colors min-h-[48px] whitespace-nowrap"
              >
                See how it works
              </a>
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Free forever. No credit card needed.
            </p>
          </div>

          {/* Animated CSS/SVG Phone Mock */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-[320px] rounded-[36px] border-[6px] border-slate-900 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-4 animate-float-gentle">
              <div className="w-20 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-4" />
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Good morning</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Today’s Plan</p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    2 min read
                  </span>
                </div>

                {/* Briefing preview */}
                <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 p-3">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    Morning Briefing · 3 topics
                  </p>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 leading-snug">
                    Clean energy storage hits record milestone · Tech & Health updates ready.
                  </p>
                </div>

                {/* Calorie ring SVG */}
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 p-3 flex items-center gap-3">
                  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
                    <circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" strokeWidth="6" className="text-slate-200 dark:text-slate-700" />
                    <circle
                      cx="32"
                      cy="32"
                      r="24"
                      fill="none"
                      stroke="#4F46E5"
                      strokeWidth="6"
                      strokeDasharray="150.8"
                      strokeDashoffset="48"
                      strokeLinecap="round"
                      transform="rotate(-90 32 32)"
                    />
                    <text x="32" y="36" textAnchor="middle" className="fill-slate-900 dark:fill-white text-[11px] font-bold font-mono">
                      620
                    </text>
                  </svg>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">Calories left</p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      1,230 eaten / 1,850 goal
                    </p>
                  </div>
                </div>

                {/* Workout preview */}
                <div className="rounded-2xl bg-orange-50 dark:bg-orange-950/30 border border-orange-100 dark:border-orange-900/50 p-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-orange-700 dark:text-orange-300">
                      Upper Body · 30 min
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Adapted for home dumbbells
                    </p>
                  </div>
                  <span className="h-8 w-8 rounded-xl bg-orange-500 text-white flex items-center justify-center text-xs font-bold">
                    Go
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Trust strip */}
      <section className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Built for busy people, students, gym beginners and curious readers.
          </p>
        </div>
      </section>

      {/* 3. The problem */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Why mornings and routines feel scattered
        </h2>
        <div className="mt-8 grid md:grid-cols-3 gap-6">
          {[
            {
              title: 'Too much news and too many tabs',
              desc: 'Endless feeds and 20 open newsletters waste your morning before you even start.',
            },
            {
              title: "Workout plans that don't fit you",
              desc: 'Cookie-cutter PDFs ignore your knees, your schedule, your equipment, and how tired you feel today.',
            },
            {
              title: 'Counting calories is a pain.',
              desc: 'Searching every ingredient by hand takes forever and turns meals into a chore.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{item.title}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. How it works */}
      <section id="how-it-works" className="bg-white dark:bg-slate-900/40 border-y border-slate-200 dark:border-slate-800 py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            How it works
          </h2>
          <div className="mt-8 grid md:grid-cols-3 gap-6">
            {[
              {
                num: '01.',
                title: 'Tell us your height, weight and goals',
                desc: 'Answer a quick 5-step setup covering your schedule, equipment, injuries, and food preferences.',
              },
              {
                num: '02.',
                title: 'Get your briefing, workout and calorie goal',
                desc: 'Ultimate Health builds your personalized 2-minute briefing, weekly training plan, and gentle macro targets.',
              },
              {
                num: '03.',
                title: 'Snap, track and watch your plan adapt.',
                desc: 'Snap meal photos, log reps in seconds, and let weekly check-ins adjust your plan automatically.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6"
              >
                <span className="text-sm font-mono font-bold text-indigo-600 dark:text-indigo-400">{step.num}</span>
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">{step.title}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Features grid (8 cards) */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Everything you need for your day
        </h2>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { icon: Newspaper, title: 'Daily briefing', desc: '1, 2, or 5-minute summaries from your topics with real source links.' },
            { icon: Headphones, title: 'Audio briefing', desc: 'Listen hands-free with speed control from 0.8x to 1.5x.' },
            { icon: Dumbbell, title: 'Adaptive AI trainer', desc: 'Weekly plans shaped around your equipment, injuries, and logged sets.' },
            { icon: Timer, title: 'Workout timer', desc: 'Guided mode with rep counters, rest chimes, voice cues, and quick swaps.' },
            { icon: Camera, title: 'Food photo calorie scanner', desc: 'Snap a plate to estimate items, portions, calories, and macros.' },
            { icon: QrCode, title: 'Barcode scan', desc: 'Instant packaged food lookups with Nutri-Score via Open Food Facts.' },
            { icon: BarChart3, title: 'Progress charts and photos', desc: 'Weight, strength, habit trends, and private side-by-side comparisons.' },
            { icon: MessageCircle, title: 'Chatbot coach', desc: 'Digi knows your current screen and helps plan meals, sets, and habits.' },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm"
              >
                <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">{feat.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Before / after previews (static) */}
      <section className="bg-white dark:bg-slate-900/40 border-y border-slate-200 dark:border-slate-800 py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            See the transformation in seconds
          </h2>
          <div className="grid lg:grid-cols-3 gap-6">
            {/* Preview 1: Briefing */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Before: 14 noisy headlines → After: 2-min digest
              </p>
              <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <p className="font-bold text-slate-900 dark:text-white">Technology & Health · 5 key points</p>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                  <li>New grid-scale battery storage cuts peak prices</li>
                  <li>10-minute brisk walks post-meal steady glucose</li>
                  <li>Why it matters: quick evening walks pay off fast</li>
                </ul>
                <p className="text-indigo-600 dark:text-indigo-400 font-medium">Sources: Reuters · NIH</p>
              </div>
            </div>

            {/* Preview 2: Food Photo SVG -> Calories */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Before: Plate photo → After: Editable macros
              </p>
              <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700 flex items-center gap-4">
                <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0" aria-hidden="true">
                  <circle cx="40" cy="40" r="36" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" />
                  <ellipse cx="32" cy="34" rx="14" ry="10" fill="#FB923C" />
                  <circle cx="52" cy="36" r="10" fill="#22C55E" />
                  <ellipse cx="42" cy="54" rx="16" ry="9" fill="#FDE047" />
                </svg>
                <div className="text-xs space-y-1">
                  <p className="font-bold text-slate-900 dark:text-white">Salmon, greens & rice bowl</p>
                  <p className="font-mono text-indigo-600 dark:text-indigo-400 font-semibold tabular-nums">
                    ~540 kcal · 38g P · 48g C · 18g F
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">Estimate only · editable grams</p>
                </div>
              </div>
            </div>

            {/* Preview 3: Week 1 -> Week 4 */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Before: Week 1 → After: Adapted Week 4
              </p>
              <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Week 1 · Bodyweight Squat</span>
                  <span className="font-mono tabular-nums">3 × 10</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                  <span>Week 4 · Goblet Squat (12 kg)</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">3 × 12</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Progressed automatically after 2 sessions felt "Just right".
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Chatbot teaser (static sample chat) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Meet Digi, your built-in coach
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Ask Digi to explain a news story simply, swap an exercise that bothers your shoulder, or suggest dinner using the protein you have left today.
            </p>
          </div>
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <div className="flex justify-end">
              <div className="max-w-sm rounded-2xl rounded-br-sm bg-indigo-600 text-white px-4 py-2.5 text-sm">
                My knee feels stiff today and I have 450 kcal left for dinner. What should I do?
              </div>
            </div>
            <div className="flex justify-start">
              <div className="max-w-md rounded-2xl rounded-bl-sm bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-4 py-3 text-sm space-y-2">
                <p>Got it — let’s keep things comfortable today:</p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Swap squats for Glute Bridges (gentle on knees).</li>
                  <li>For dinner (~430 kcal, 34g protein): Grilled tofu or chicken stir-fry with steamed rice.</li>
                </ul>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Want me to update today’s workout? (If knee pain persists, check with a physical therapist.)
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Who it's for */}
      <section className="bg-white dark:bg-slate-900/40 border-y border-slate-200 dark:border-slate-800 py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Who it’s for</h2>
          <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: 'Busy professionals', text: 'Get briefed in 2 minutes and fit in a 15-minute desk or home workout.' },
              { title: 'Students', text: 'Free forever with no paywalls blocking core workouts, scans, or habits.' },
              { title: 'Gym beginners', text: 'Clear step-by-step exercise guides with gentle progressions and zero pressure.' },
              { title: 'Anyone building healthy habits', text: 'Track water, sleep, steps, and meals calmly in one place.' },
            ].map((who) => (
              <div key={who.title} className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                <h3 className="font-bold text-slate-900 dark:text-white">{who.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{who.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Everything included free */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-600 p-8 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                100% free, no subscriptions
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Every feature is unlocked from day one. No paywalls, no credit card needed.
              </p>
            </div>
            <p className="text-3xl font-extrabold font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">$0 forever</p>
          </div>
          <ul className="mt-6 grid sm:grid-cols-2 gap-3 text-sm text-slate-700 dark:text-slate-300">
            {[
              'Daily briefings across all your favorite topics + audio',
              'Adaptive workout plans & 64-exercise library',
              'Food photo calorie scanner, barcode scan & text logging',
              'Habits, water, progress charts & private photos',
              'Unlimited Digi AI coach conversations & history',
              'Offline PWA support with automatic cloud sync',
            ].map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={primaryAction}
            className="mt-7 w-full sm:w-auto px-7 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm min-h-[44px]"
          >
            {primaryLabel}
          </button>
        </div>
      </section>

      {/* 10. FAQ Accordion */}
      <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-center">
          Frequently asked questions
        </h2>
        <div className="mt-8 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 flex items-center justify-between text-left font-semibold text-sm sm:text-base text-slate-900 dark:text-white min-h-[52px]"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 11. Final CTA */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14">
        <div className="rounded-3xl bg-indigo-600 text-white p-8 sm:p-12 text-center space-y-4">
          <h2 className="text-3xl font-extrabold tracking-tight">Start your better day.</h2>
          <p className="text-indigo-100 max-w-md mx-auto text-sm sm:text-base">
            Join Ultimate Health free forever — your morning briefing, adaptive trainer, and calorie scanner in one calm workspace.
          </p>
          <button
            type="button"
            onClick={primaryAction}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-sm sm:text-base min-h-[48px]"
          >
            {primaryLabel}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* 12. Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-4 space-y-2">
            <span className="text-lg font-extrabold text-slate-900 dark:text-white">Ultimate Health</span>
            <p className="text-sm text-slate-500 dark:text-slate-400">Your day, in 2 minutes.</p>
          </div>
          <div className="md:col-span-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-indigo-600">Features</a>
            <a href="#how-it-works" className="hover:text-indigo-600">How it works</a>
            <a href="#faq" className="hover:text-indigo-600">FAQ</a>
            <button type="button" onClick={() => setInfoModal('terms')} className="hover:text-indigo-600">Terms</button>
            <button type="button" onClick={() => setInfoModal('privacy')} className="hover:text-indigo-600">Privacy</button>
            <button type="button" onClick={() => setInfoModal('contact')} className="hover:text-indigo-600">Contact</button>
          </div>
          <div className="md:col-span-4 flex flex-col items-start md:items-end gap-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              100% free forever · No subscription required
            </p>
            <button
              type="button"
              onClick={primaryAction}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold min-h-[44px]"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile sticky Start free bar (<=15% mobile viewport) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">Ultimate Health</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Free forever · No card</p>
        </div>
        <button
          type="button"
          onClick={primaryAction}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold min-h-[44px] whitespace-nowrap shrink-0"
        >
          {primaryLabel}
        </button>
      </div>

      {/* Terms / Privacy / Contact Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold capitalize text-slate-900 dark:text-white">{infoModal}</h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Close"
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {infoModal === 'terms' &&
                'Ultimate Health offers general wellness, fitness, and nutrition information only and is not a substitute for professional medical advice. You retain full ownership of your logs and photos.'}
              {infoModal === 'privacy' &&
                'Your profile, progress photos, food diary, and Digi chats are isolated to your private account. You can export or delete all data and photos anytime inside Settings.'}
              {infoModal === 'contact' &&
                'Questions or suggestions? Sign in and send a note via the Feedback form inside Me -> Settings.'}
            </p>
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="mt-5 w-full rounded-xl bg-indigo-600 text-white py-2.5 text-sm font-semibold min-h-[44px]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
