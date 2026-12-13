import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  History,
  Maximize2,
  MessageCircle,
  Minimize2,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import {
  BodyProfile,
  ChatMessage,
  ChatPendingAction,
  ChatSession,
  DigiMemory,
  ScreenContextPayload,
  UserAccount,
} from '../types';
import {
  createChatSession,
  deleteAllChatsAndMemories,
  deleteChatSession,
  getChatMessages,
  getChatSessions,
  renameChatSession,
  saveChatMessage,
  submitFeedback,
  updateChatMessageFeedback,
  upsertMemory,
} from '../services/dataService';
import { streamDigiChatApi } from '../services/api';
import { enqueueSyncItem, getSyncQueue, removeSyncItem } from '../services/offlineDb';
import { getTodayDateKey } from '../utils/nutrition';

interface DigiChatDrawerProps {
  account: UserAccount;
  profile: BodyProfile;
  memories: DigiMemory[];
  screenContext: ScreenContextPayload;
  dailySummary: Record<string, unknown>;
  isOnline: boolean;
  externalPrompt?: { text: string; seq: number } | null;
  onExecuteToolAction: (
    toolName: string,
    args: Record<string, unknown>
  ) => Promise<{ summary: string; undo?: () => Promise<void> }>;
  onIncrementChatUsage: () => void;
  onUpdatePreferences: (patch: Partial<UserAccount['preferences']>) => void;
  onMemoryAdded: (mem: DigiMemory) => void;
}

function trackAnalytics(event: string, meta?: Record<string, unknown>) {
  try {
    const raw = localStorage.getItem('dd_analytics');
    const list = raw ? JSON.parse(raw) : [];
    list.push({ event, meta, ts: Date.now() });
    localStorage.setItem('dd_analytics', JSON.stringify(list.slice(-100)));
  } catch {
    // ignore storage errors
  }
}

function getContextChips(ctx: ScreenContextPayload): string[] {
  if (ctx.currentScreen === 'briefing') {
    return ['Explain simply', 'Why does this matter?', 'Summarize in 1 line'];
  }
  if (ctx.currentScreen === 'workout_mode' || ctx.currentScreen === 'fitness') {
    return ['Show me the form', 'Swap this exercise', 'Make it easier', 'Too hard'];
  }
  if (ctx.currentScreen === 'food') {
    return ['Is this a big portion?', 'Fix this item', 'What should I eat next?'];
  }
  if (ctx.currentScreen === 'me' || ctx.currentScreen === 'settings') {
    return ['How am I doing?', 'Why did my weight change?', 'Adjust my plan'];
  }
  return ['Plan my day', "What's left today?", 'Quick 10-minute workout'];
}

function isQuietHoursNow(start = '22:00', end = '07:00'): boolean {
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (start > end) {
    return hhmm >= start || hhmm < end;
  }
  return hhmm >= start && hhmm < end;
}

export const DigiChatDrawer: React.FC<DigiChatDrawerProps> = ({
  account,
  profile,
  memories,
  screenContext,
  dailySummary,
  isOnline,
  externalPrompt,
  onExecuteToolAction,
  onIncrementChatUsage,
  onUpdatePreferences,
  onMemoryAdded,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpandedMobile, setIsExpandedMobile] = useState(false);
  const [panelTab, setPanelTab] = useState<'chat' | 'history' | 'settings'>('chat');

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<{ base64: string; mimeType: string } | null>(null);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [plusNoteMode, setPlusNoteMode] = useState<'none' | 'link' | 'note'>('none');
  const [plusValue, setPlusValue] = useState('');

  const [streaming, setStreaming] = useState(false);
  const [streamError, setStreamError] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [proactiveBubble, setProactiveBubble] = useState<string | null>(null);

  const [listening, setListening] = useState(false);
  const [feedbackOpenId, setFeedbackOpenId] = useState<string | null>(null);
  const [feedbackReason, setFeedbackReason] = useState('');
  const [undoBanner, setUndoBanner] = useState<{ label: string; undo: () => Promise<void> } | null>(null);

  const listEndRef = useRef<HTMLDivElement>(null);

  // Keyboard shortcuts: C toggles, Esc closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      } else if (!inField && (e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsOpen((v) => {
          const next = !v;
          if (next) {
            setUnreadCount(0);
            trackAnalytics('chat_opened');
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  // Load chat sessions
  useEffect(() => {
    let active = true;
    (async () => {
      const list = await getChatSessions(account.uid);
      if (!active) return;
      setSessions(list);
      if (list.length > 0) {
        setActiveChatId(list[0].id);
        const msgs = await getChatMessages(account.uid, list[0].id);
        if (active) setMessages(msgs);
      }
    })();
    return () => {
      active = false;
    };
  }, [account.uid]);

  // Proactive nudge (at most 1/day, respecting notifications & quiet hours)
  useEffect(() => {
    if (
      !account.preferences.notificationsEnabled ||
      !account.preferences.proactiveCoaching ||
      isQuietHoursNow(account.preferences.quietHoursStart, account.preferences.quietHoursEnd)
    ) {
      return;
    }
    const todayKey = getTodayDateKey();
    const shownKey = `dd_proactive_${todayKey}`;
    if (localStorage.getItem(shownKey)) return;

    const timer = setTimeout(() => {
      const proteinLeft = Number(dailySummary.proteinLeft || 0);
      const suggestion =
        proteinLeft >= 25
          ? `You have ${proteinLeft}g of protein left today. Want snack ideas?`
          : 'Want a quick 2-minute check-in on today’s plan?';
      setProactiveBubble(suggestion);
      setUnreadCount((c) => Math.max(1, c));
      localStorage.setItem(shownKey, '1');
    }, 5000);
    return () => clearTimeout(timer);
  }, [account.preferences.notificationsEnabled, account.preferences.proactiveCoaching]);

  // External trigger (e.g. "Ask Digi about this")
  useEffect(() => {
    if (externalPrompt?.text) {
      setIsOpen(true);
      setPanelTab('chat');
      setUnreadCount(0);
      void sendMessage(externalPrompt.text);
    }
  }, [externalPrompt?.seq]);

  // Scroll to bottom
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming, isOpen]);

  // Flush queued offline chat messages when reconnected
  useEffect(() => {
    if (!isOnline) return;
    (async () => {
      const q = await getSyncQueue(account.uid);
      const pendingChats = q.filter((i) => i.type === 'chat_message');
      for (const item of pendingChats) {
        await removeSyncItem(item.id);
        const text = String(item.payload.text || '');
        if (text) {
          await sendMessage(text);
        }
      }
    })();
  }, [isOnline]);

  const openChat = () => {
    setIsOpen(true);
    setUnreadCount(0);
    setProactiveBubble(null);
    trackAnalytics('chat_opened');
  };

  const handleStartNewChat = async () => {
    const s = await createChatSession(account.uid, 'New conversation');
    setSessions((prev) => [s, ...prev]);
    setActiveChatId(s.id);
    setMessages([]);
    setPanelTab('chat');
  };

  const handleSelectSession = async (chatId: string) => {
    setActiveChatId(chatId);
    const msgs = await getChatMessages(account.uid, chatId);
    setMessages(msgs);
    setPanelTab('chat');
  };

  const speakReply = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = account.preferences.voiceSpeed || 1.0;
    window.speechSynthesis.speak(u);
  };

  const sendMessage = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed && !attachedImage) return;

    setStreamError('');
    setLastFailedPrompt(trimmed);
    if (!overrideText) setInput('');

    let chatId = activeChatId;
    if (!chatId) {
      const created = await createChatSession(account.uid, trimmed.slice(0, 48) || 'Daily chat');
      setSessions((prev) => [created, ...prev]);
      chatId = created.id;
      setActiveChatId(chatId);
    }

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      userId: account.uid,
      chatId,
      role: 'user',
      content: trimmed || 'Attached photo for analysis',
      screenContext: screenContext.currentScreen,
      createdAtIso: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    trackAnalytics('message_sent', { screen: screenContext.currentScreen });

    if (!isOnline) {
      await enqueueSyncItem(account.uid, 'chat_message', { text: trimmed, chatId });
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now()}_offline`,
          userId: account.uid,
          chatId: chatId!,
          role: 'model',
          content: 'You are offline right now. Your message is saved and will send automatically once you reconnect.',
          createdAtIso: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    await saveChatMessage(account.uid, userMsg);

    const modelId = `msg_${Date.now()}_m`;
    setMessages((prev) => [
      ...prev,
      {
        id: modelId,
        userId: account.uid,
        chatId: chatId!,
        role: 'model',
        content: '',
        createdAtIso: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setStreaming(true);

    const imgPayload = attachedImage;
    setAttachedImage(null);
    let accumulated = '';
    let pendingToolAction: ChatPendingAction | undefined;

    await streamDigiChatApi(
      {
        messages: nextMessages.slice(-20).map((m) => ({ role: m.role, content: m.content })),
        screenContext,
        profile,
        memory: memories.map((m) => ({ key: m.key, value: m.value })),
        dailySummary,
        today: getTodayDateKey(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        ...(imgPayload ? { imageBase64: imgPayload.base64, imageMimeType: imgPayload.mimeType } : {}),
      },
      {
        onChunk: (chunk) => {
          accumulated += chunk;
          setMessages((prev) =>
            prev.map((m) => (m.id === modelId ? { ...m, content: accumulated } : m))
          );
        },
        onToolCall: (call) => {
          const readOnly = ['get_screen_context', 'get_profile', 'get_daily_summary', 'get_progress'].includes(call.name);
          if (readOnly) return;
          pendingToolAction = {
            id: call.id,
            toolName: call.name,
            summary: `${call.name.replace(/_/g, ' ')}: ${JSON.stringify(call.args)}`,
            args: call.args,
            status: 'pending',
          };
          setMessages((prev) =>
            prev.map((m) =>
              m.id === modelId
                ? {
                    ...m,
                    content:
                      accumulated ||
                      `I prepared this action for you: ${call.name.replace(/_/g, ' ')}. Please confirm below.`,
                    pendingAction: pendingToolAction,
                  }
                : m
            )
          );
        },
        onDone: async () => {
          setStreaming(false);
          onIncrementChatUsage();
          const finalText =
            accumulated.trim() ||
            (pendingToolAction ? `Please confirm: ${pendingToolAction.summary}` : 'Done!');
          if (finalText) {
            await saveChatMessage(account.uid, {
              id: modelId,
              userId: account.uid,
              chatId: chatId!,
              role: 'model',
              content: finalText,
              screenContext: screenContext.currentScreen,
              sources: screenContext.selectedItem ? [`From: ${screenContext.selectedItem}`] : [],
            });
            if (account.preferences.voiceReplies) {
              speakReply(finalText);
            }
            if (!isOpen) setUnreadCount((c) => c + 1);
          }
        },
        onError: (errMsg) => {
          setStreaming(false);
          setStreamError(errMsg);
          setInput(trimmed);
          setMessages((prev) => prev.filter((m) => m.id !== modelId));
        },
      }
    );
  };

  const handleConfirmAction = async (msgId: string, action: ChatPendingAction) => {
    try {
      const result = await onExecuteToolAction(action.toolName, action.args);
      trackAnalytics('action_confirmed', { tool: action.toolName });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.pendingAction
            ? { ...m, pendingAction: { ...m.pendingAction, status: 'confirmed' } }
            : m
        )
      );
      if (result.undo) {
        setUndoBanner({ label: result.summary, undo: result.undo });
        setTimeout(() => setUndoBanner(null), 10000);
      }
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleCancelAction = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.pendingAction
          ? { ...m, pendingAction: { ...m.pendingAction, status: 'cancelled' } }
          : m
      )
    );
  };

  const handleVoiceMic = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      setStreamError('Voice input is not supported in this browser.');
      return;
    }
    const rec = new (SpeechRec as new () => {
      lang: string;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
    })();
    rec.lang = 'en-US';
    rec.onresult = (e) => setInput((prev) => `${prev} ${e.results[0][0].transcript}`.trim());
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  const handleAttachPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setAttachedImage({ base64: String(reader.result), mimeType: file.type || 'image/jpeg' });
    };
    reader.readAsDataURL(file);
  };

  const chips = useMemo(() => getContextChips(screenContext), [screenContext]);
  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(historySearch.toLowerCase())
  );

  return (
    <>
      {/* Proactive Suggestion Bubble above floating button */}
      {!isOpen && proactiveBubble && (
        <div className="fixed bottom-36 md:bottom-24 right-4 md:right-6 z-40 max-w-[260px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg p-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const text = proactiveBubble;
                setProactiveBubble(null);
                openChat();
                void sendMessage(text);
              }}
              className="text-left text-slate-800 dark:text-slate-100 font-medium hover:text-indigo-600"
            >
              {proactiveBubble}
            </button>
            <button
              type="button"
              onClick={() => setProactiveBubble(null)}
              aria-label="Dismiss suggestion"
              className="text-slate-400 hover:text-slate-600 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onUpdatePreferences({ proactiveCoaching: false });
              setProactiveBubble(null);
            }}
            className="mt-1.5 text-[11px] text-slate-400 hover:text-slate-600"
          >
            Turn off proactive nudges
          </button>
        </div>
      )}

      {/* Floating Round Chat Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={openChat}
          aria-label="Open Digi AI coach (Shortcut: C)"
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 h-14 w-14 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
        >
          <MessageCircle className="w-6 h-6" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 rounded-full bg-orange-500 text-white text-[11px] font-bold flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Drawer (Mobile Bottom Sheet / Desktop Right Panel) */}
      {isOpen && (
        <aside
          aria-label="Digi AI Coach"
          className={`fixed z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col transition-all duration-200
            left-0 right-0 bottom-0 rounded-t-3xl md:rounded-none md:left-auto md:top-0 md:bottom-0 md:right-0 md:w-[400px]
            ${isExpandedMobile ? 'h-[92vh] md:h-full' : 'h-[58vh] md:h-full'}
          `}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                D
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Digi</span>
                  <span
                    className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    title={isOnline ? 'Online' : 'Offline'}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isOnline ? 'Coach & assistant · Always free' : 'Offline mode · Replies queued'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleStartNewChat()}
                title="New chat"
                aria-label="New chat"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPanelTab(panelTab === 'history' ? 'chat' : 'history')}
                title="History"
                aria-label="Chat history"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <History className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPanelTab(panelTab === 'settings' ? 'chat' : 'settings')}
                title="Chat settings"
                aria-label="Chat settings"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsExpandedMobile((v) => !v)}
                aria-label="Expand chat"
                className="md:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                {isExpandedMobile ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Digi"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* HISTORY VIEW */}
          {panelTab === 'history' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="search"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search past chats..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs min-h-[40px]"
                />
              </div>

              <div className="space-y-2">
                {filteredSessions.map((s) => (
                  <div
                    key={s.id}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                      activeChatId === s.id
                        ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {renamingChatId === s.id ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!renameText.trim()) return;
                          await renameChatSession(account.uid, s.id, renameText.trim());
                          setSessions((prev) =>
                            prev.map((x) => (x.id === s.id ? { ...x, title: renameText.trim() } : x))
                          );
                          setRenamingChatId(null);
                        }}
                        className="flex-1 flex gap-1"
                      >
                        <input
                          type="text"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          className="flex-1 rounded-lg border border-indigo-500 px-2 py-1 text-xs"
                        />
                        <button type="submit" className="text-xs font-semibold text-indigo-600">
                          Save
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSelectSession(s.id)}
                        className="flex-1 text-left min-w-0"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{s.title}</p>
                        {s.lastMessagePreview && (
                          <p className="text-[11px] text-slate-500 truncate">{s.lastMessagePreview}</p>
                        )}
                      </button>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingChatId(s.id);
                          setRenameText(s.title);
                        }}
                        className="text-[11px] text-slate-500 hover:text-indigo-600 px-1.5"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteChatSession(account.uid, s.id);
                          setSessions((prev) => prev.filter((x) => x.id !== s.id));
                          if (activeChatId === s.id) {
                            setActiveChatId(null);
                            setMessages([]);
                          }
                        }}
                        aria-label="Delete chat"
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {sessions.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAllChatsAndMemories(account.uid);
                    setSessions([]);
                    setActiveChatId(null);
                    setMessages([]);
                  }}
                  className="w-full py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 text-xs font-semibold"
                >
                  Delete all chats
                </button>
              )}
            </div>
          )}

          {/* SETTINGS VIEW */}
          {panelTab === 'settings' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                <span className="font-semibold">Read Digi replies aloud automatically</span>
                <input
                  type="checkbox"
                  checked={account.preferences.voiceReplies}
                  onChange={(e) => onUpdatePreferences({ voiceReplies: e.target.checked })}
                />
              </label>
              <div>
                <label className="block font-semibold mb-1">
                  Voice playback speed ({account.preferences.voiceSpeed}x)
                </label>
                <input
                  type="range"
                  min={0.8}
                  max={1.5}
                  step={0.1}
                  value={account.preferences.voiceSpeed}
                  onChange={(e) => onUpdatePreferences({ voiceSpeed: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                />
              </div>
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                <span className="font-semibold">Proactive daily suggestion (max 1/day)</span>
                <input
                  type="checkbox"
                  checked={account.preferences.proactiveCoaching}
                  onChange={(e) => onUpdatePreferences({ proactiveCoaching: e.target.checked })}
                />
              </label>
              <button
                type="button"
                onClick={() => setPanelTab('chat')}
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold"
              >
                Back to chat
              </button>
            </div>
          )}

          {/* CHAT MESSAGES VIEW */}
          {panelTab === 'chat' && (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Screen awareness tag */}
                <p className="text-[11px] text-center text-slate-400">
                  Viewing: <span className="capitalize font-medium">{screenContext.currentScreen.replace('_', ' ')}</span>
                  {screenContext.selectedItem ? ` · ${screenContext.selectedItem}` : ''}
                </p>

                {/* Welcome message */}
                {messages.length === 0 && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-3.5 py-2.5 text-sm leading-relaxed">
                      Hi, I’m Digi. I can brief you, coach your workouts and help with your meals. What do you need?
                    </div>
                  </div>
                )}

                {messages.map((m) => (
                  <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'rounded-br-sm bg-indigo-600 text-white'
                          : 'rounded-bl-sm bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {m.content || (streaming ? 'Thinking...' : '')}
                    </div>

                    {/* Pending Confirmation Card */}
                    {m.pendingAction && (
                      <div className="mt-2 max-w-[88%] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 p-3 text-xs space-y-2">
                        <p className="font-bold text-indigo-900 dark:text-indigo-200">
                          Confirm change: {m.pendingAction.toolName.replace(/_/g, ' ')}
                        </p>
                        <p className="text-slate-700 dark:text-slate-300 break-words">
                          {m.pendingAction.summary}
                        </p>
                        {m.pendingAction.status === 'pending' ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleConfirmAction(m.id, m.pendingAction!)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelAction(m.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <p className="font-semibold capitalize text-emerald-600 dark:text-emerald-400">
                            {m.pendingAction.status}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Source chips */}
                    {m.sources && m.sources.length > 0 && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {m.sources.join(' · ')}
                      </p>
                    )}

                    {/* Reply Actions */}
                    {m.role === 'model' && m.content && (
                      <div className="mt-1 flex items-center gap-2 text-slate-400">
                        <span className="text-[10px]">{m.createdAtIso || ''}</span>
                        <button
                          type="button"
                          onClick={() => void navigator.clipboard.writeText(m.content)}
                          aria-label="Copy reply"
                          className="p-1 hover:text-slate-600"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => speakReply(m.content)}
                          aria-label="Read aloud"
                          className="p-1 hover:text-slate-600"
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void sendMessage(lastFailedPrompt || 'Please try that again differently')}
                          aria-label="Regenerate"
                          className="p-1 hover:text-slate-600"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (activeChatId) await updateChatMessageFeedback(account.uid, activeChatId, m.id, 'up');
                            trackAnalytics('thumbs_feedback', { rating: 'up' });
                          }}
                          aria-label="Thumbs up"
                          className="p-1 hover:text-emerald-500"
                        >
                          <ThumbsUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFeedbackOpenId(feedbackOpenId === m.id ? null : m.id)}
                          aria-label="Thumbs down"
                          className="p-1 hover:text-red-500"
                        >
                          <ThumbsDown className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {feedbackOpenId === m.id && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await submitFeedback(feedbackReason || 'Thumbs down', 'digi_chat', 'down', account.uid);
                          if (activeChatId) {
                            await updateChatMessageFeedback(account.uid, activeChatId, m.id, `down: ${feedbackReason}`);
                          }
                          setFeedbackOpenId(null);
                          setFeedbackReason('');
                        }}
                        className="mt-1 flex gap-1.5 w-full max-w-[85%]"
                      >
                        <input
                          type="text"
                          value={feedbackReason}
                          onChange={(e) => setFeedbackReason(e.target.value)}
                          placeholder="What went wrong? (optional)"
                          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs"
                        />
                        <button type="submit" className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs">
                          Send
                        </button>
                      </form>
                    )}
                  </div>
                ))}

                {undoBanner && (
                  <div className="rounded-xl bg-slate-900 dark:bg-slate-800 text-white p-2.5 flex items-center justify-between text-xs">
                    <span>{undoBanner.label}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await undoBanner.undo();
                        setUndoBanner(null);
                      }}
                      className="inline-flex items-center gap-1 text-orange-400 font-semibold"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                  </div>
                )}

                {streamError && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3 text-xs text-red-700 dark:text-red-300 space-y-2">
                    <p>{streamError}</p>
                    {lastFailedPrompt && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void sendMessage(lastFailedPrompt)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div ref={listEndRef} />
              </div>

              {/* Dynamic Screen-Aware Suggestion Chips */}
              <div className="px-3 pt-2 pb-1 flex gap-1.5 overflow-x-auto border-t border-slate-100 dark:border-slate-800 shrink-0">
                {chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      trackAnalytics('suggestion_tapped', { chip });
                      void sendMessage(chip);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Plus menu (paste link / add memory note) */}
              {showPlusMenu && (
                <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 space-y-2 text-xs">
                  {plusNoteMode === 'none' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPlusNoteMode('link')}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                      >
                        Paste a link
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlusNoteMode('note')}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                      >
                        Save memory note
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!plusValue.trim()) return;
                        if (plusNoteMode === 'link') {
                          setInput(`Summarize this link: ${plusValue.trim()}`);
                        } else {
                          const mem = await upsertMemory(account.uid, {
                            key: 'User Note',
                            value: plusValue.trim(),
                            category: 'Preferences',
                          });
                          onMemoryAdded(mem);
                        }
                        setPlusValue('');
                        setPlusNoteMode('none');
                        setShowPlusMenu(false);
                      }}
                      className="flex gap-1.5"
                    >
                      <input
                        type="text"
                        value={plusValue}
                        onChange={(e) => setPlusValue(e.target.value)}
                        placeholder={plusNoteMode === 'link' ? 'https://...' : 'e.g. I prefer morning workouts'}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                      />
                      <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">
                        Add
                      </button>
                    </form>
                  )}
                </div>
              )}

              {attachedImage && (
                <div className="px-3 py-1.5 flex items-center justify-between bg-indigo-50 dark:bg-indigo-950/40 text-xs">
                  <span>Photo attached for Digi</span>
                  <button type="button" onClick={() => setAttachedImage(null)} className="text-red-500 font-semibold">
                    Remove
                  </button>
                </div>
              )}

              {/* Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowPlusMenu((v) => !v);
                    setPlusNoteMode('none');
                  }}
                  aria-label="More options"
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <label
                  aria-label="Attach photo"
                  className="cursor-pointer p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <Camera className="w-4 h-4" />
                  <input type="file" accept="image/*" className="sr-only" onChange={handleAttachPhoto} />
                </label>
                <button
                  type="button"
                  onClick={handleVoiceMic}
                  aria-label="Voice input"
                  className={`p-2 rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center ${
                    listening ? 'bg-orange-500 text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask Digi anything..."
                  className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm min-h-[40px]"
                />
                <button
                  type="submit"
                  disabled={streaming}
                  aria-label="Send message"
                  className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white min-h-[40px] min-w-[40px] flex items-center justify-center disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

              <p className="px-3 pb-2 text-[10px] text-center text-slate-400 shrink-0">
                Digi can make mistakes. This is general wellness guidance, not medical advice.
              </p>
            </>
          )}
        </aside>
      )}
    </>
  );
};
