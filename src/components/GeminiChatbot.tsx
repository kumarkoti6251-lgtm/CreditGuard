import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Globe,
  History,
  Loader2,
  MessageSquare,
  Mic,
  Plus,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  CHAT_LANGUAGES,
  CHAT_UI_STRINGS,
  isChatLanguageCode,
  type ChatLanguageCode,
} from '../i18n/chatLanguages';
import {
  chatApi,
  extractApiError,
  type ChatMessageRecord,
  type ChatSessionSummary,
} from '../services/api';

const LAST_SESSION_STORAGE_KEY = 'creditguard_last_chat_session';
const CHAT_LANG_STORAGE_KEY = 'creditguard_chat_language';
const MAX_RECORDING_SECONDS = 45;

const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of PREFERRED_AUDIO_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function formatRecordingTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatSessionTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    if (sameDay) {
      return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

function renderInlineFormatted(line: string, keyPrefix: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="font-mono text-[11px] bg-slate-200/70 text-slate-900 px-1 py-0.5 rounded-xs"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
}

function FormattedReply({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (idx: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${idx}`} className="list-disc pl-4 space-y-1 my-1.5">
        {listItems.map((item, i) => (
          <li key={`li-${idx}-${i}`} className="leading-relaxed">
            {renderInlineFormatted(item, `li-${idx}-${i}`)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed || /^-{3,}$/.test(trimmed)) {
      flushList(idx);
      return;
    }
    const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      flushList(idx);
      blocks.push(
        <p key={`h-${idx}`} className="font-semibold text-slate-900 pt-1.5">
          {renderInlineFormatted(headingMatch[1], `h-${idx}`)}
        </p>
      );
      return;
    }
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }
    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed my-1">
        {renderInlineFormatted(trimmed, `p-${idx}`)}
      </p>
    );
  });
  flushList(lines.length);

  return <div className="space-y-0.5 text-xs text-slate-700">{blocks}</div>;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export default function GeminiChatbot() {
  const { language: appLanguage, setLanguage: setAppLanguage } = useApp();
  const location = useLocation();
  const [chatLanguage, setChatLanguage] = useState<ChatLanguageCode>(() => {
    try {
      const saved = window.localStorage.getItem(CHAT_LANG_STORAGE_KEY);
      if (isChatLanguageCode(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return isChatLanguageCode(appLanguage) ? appLanguage : 'en';
  });
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionLoadingId, setSessionLoadingId] = useState<string | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSessionTitle, setActiveSessionTitle] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const hasRestoredLastSession = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef(false);
  const mountedRef = useRef(true);

  const ui = CHAT_UI_STRINGS[chatLanguage];

  // Sync when the user switches the global app language (en / kn / hi)
  const prevAppLangRef = useRef(appLanguage);
  useEffect(() => {
    if (prevAppLangRef.current !== appLanguage) {
      prevAppLangRef.current = appLanguage;
      if (isChatLanguageCode(appLanguage)) {
        setChatLanguage(appLanguage);
        try {
          window.localStorage.setItem(CHAT_LANG_STORAGE_KEY, appLanguage);
        } catch {
          // ignore
        }
      }
    }
  }, [appLanguage]);

  const handleSelectChatLanguage = (code: ChatLanguageCode) => {
    setChatLanguage(code);
    try {
      window.localStorage.setItem(CHAT_LANG_STORAGE_KEY, code);
    } catch {
      // ignore
    }
    if (code === 'en' || code === 'kn' || code === 'hi') {
      prevAppLangRef.current = code;
      setAppLanguage(code);
    }
  };

  const fetchSessions = useCallback(async (): Promise<ChatSessionSummary[]> => {
    setSessionsLoading(true);
    try {
      const list = await chatApi.getSessions();
      setSessions(list);
      return list;
    } catch {
      return [];
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const openSavedSession = useCallback(async (sessionId: string) => {
    setSessionLoadingId(sessionId);
    setError(null);
    try {
      const data = await chatApi.getSession(sessionId);
      setActiveSessionId(data.session.id);
      setActiveSessionTitle(data.session.title);
      setMessages(data.messages);
      setView('chat');
      if (isChatLanguageCode(data.session.language)) {
        setChatLanguage(data.session.language);
      }
      try {
        window.localStorage.setItem(LAST_SESSION_STORAGE_KEY, data.session.id);
      } catch {
        // ignore storage errors
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load that conversation.'));
      try {
        window.localStorage.removeItem(LAST_SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
    } finally {
      setSessionLoadingId(null);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const initOnOpen = async () => {
      const list = await fetchSessions();
      if (cancelled) return;

      if (!hasRestoredLastSession.current) {
        hasRestoredLastSession.current = true;
        try {
          const savedId = window.localStorage.getItem(LAST_SESSION_STORAGE_KEY);
          if (savedId && list.some((s) => s.id === savedId)) {
            await openSavedSession(savedId);
          }
        } catch {
          // ignore storage errors
        }
      }
    };

    void initOnOpen();
    return () => {
      cancelled = true;
    };
  }, [open, fetchSessions, openSavedSession]);

  useEffect(() => {
    if (open && view === 'chat') {
      inputRef.current?.focus();
    }
  }, [open, view]);

  useEffect(() => {
    if (view === 'chat' && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open, view]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const releaseMicResources = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    cancelRecordingRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore stop errors
      }
    }
    releaseMicResources();
    setIsRecording(false);
    setRecordingSeconds(0);
  }, [releaseMicResources]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelRecordingRef.current = true;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      releaseMicResources();
    };
  }, [releaseMicResources]);

  useEffect(() => {
    if ((!open || view !== 'chat') && isRecording) {
      cancelVoiceRecording();
    }
  }, [open, view, isRecording, cancelVoiceRecording]);

  const sendMessage = async (
    textOverride?: string,
    opts?: { languageOverride?: ChatLanguageCode; inputMode?: 'text' | 'voice' }
  ) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || loading) return;

    const effectiveLang = opts?.languageOverride ?? chatLanguage;
    const optimisticUserId = `u-${Date.now()}`;
    const userTurn: ChatMessageRecord = {
      id: optimisticUserId,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const historyPayload = messages.map((m) => ({ role: m.role, text: m.text }));
    setView('chat');
    setMessages((prev) => [...prev, userTurn]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await chatApi.sendMessage({
        session_id: activeSessionId,
        message: trimmed,
        history: historyPayload,
        language: effectiveLang,
        current_page: location.pathname,
        input_mode: opts?.inputMode ?? 'text',
      });

      setActiveSessionId(res.session_id);
      setActiveSessionTitle(res.session_title);
      try {
        window.localStorage.setItem(LAST_SESSION_STORAGE_KEY, res.session_id);
      } catch {
        // ignore storage errors
      }

      setMessages((prev) => [
        ...prev.map((m) => (m.id === optimisticUserId ? { ...m, id: res.user_message_id } : m)),
        {
          id: res.model_message_id,
          role: 'model',
          text: res.reply,
          timestamp: res.timestamp,
        },
      ]);

      void fetchSessions();
    } catch (err) {
      setError(extractApiError(err, 'Unable to get a response right now. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const stopVoiceRecording = useCallback(() => {
    cancelRecordingRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      releaseMicResources();
      setIsRecording(false);
      setRecordingSeconds(0);
    }
  }, [releaseMicResources]);

  const startVoiceRecording = async () => {
    if (loading || isTranscribing || isRecording) return;
    setError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(ui.micUnsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;

      const preferredMime = pickSupportedAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = cancelRecordingRef.current;
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        const chunks = [...audioChunksRef.current];
        releaseMicResources();

        if (!mountedRef.current) return;
        setIsRecording(false);
        setRecordingSeconds(0);

        if (wasCancelled) return;

        const audioBlob = new Blob(chunks, { type: mimeType });
        if (audioBlob.size < 400) {
          setError(ui.micNoSpeech);
          return;
        }

        void (async () => {
          setIsTranscribing(true);
          setError(null);
          try {
            const base64Audio = await blobToBase64(audioBlob);
            const result = await chatApi.transcribeAudio({
              audio_base64: base64Audio,
              mime_type: mimeType,
              preferred_language: chatLanguage,
            });
            if (!mountedRef.current) return;

            const transcript = result.transcript?.trim() ?? '';
            if (!transcript) {
              setError(ui.micNoSpeech);
              return;
            }

            let targetLang: ChatLanguageCode = chatLanguage;
            if (isChatLanguageCode(result.detected_language)) {
              targetLang = result.detected_language;
              handleSelectChatLanguage(result.detected_language);
            }

            setIsTranscribing(false);
            await sendMessage(transcript, {
              languageOverride: targetLang,
              inputMode: 'voice',
            });
          } catch (err) {
            if (!mountedRef.current) return;
            setError(extractApiError(err, 'Unable to transcribe voice message. Please try again.'));
          } finally {
            if (mountedRef.current) {
              setIsTranscribing(false);
            }
          }
        })();
      };

      recorder.onerror = () => {
        releaseMicResources();
        if (!mountedRef.current) return;
        setIsRecording(false);
        setRecordingSeconds(0);
        setError(ui.micUnsupported);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);

      const startedAt = Date.now();
      recordingTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          stopVoiceRecording();
        }
      }, 250);
    } catch (err: unknown) {
      releaseMicResources();
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
        setError(ui.micDenied);
      } else {
        setError(extractApiError(err, ui.micDenied));
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setActiveSessionTitle(null);
    setMessages([]);
    setError(null);
    setInput('');
    setView('chat');
    try {
      window.localStorage.removeItem(LAST_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleBackNavigation = () => {
    setError(null);
    if (view === 'history') {
      setView('chat');
      return;
    }
    if (messages.length > 0 || activeSessionId) {
      if (sessions.length > 0) {
        setView('history');
      } else {
        handleNewChat();
      }
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    try {
      await chatApi.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        handleNewChat();
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to delete chat history item.'));
    }
  };

  const handleCopyReply = async (id: string, text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    }
  };

  const canGoBack = view === 'history' || messages.length > 0 || activeSessionId !== null;
  const backButtonLabel = view === 'history' ? ui.back : sessions.length > 0 ? ui.history : ui.back;
  const activeLangMeta = CHAT_LANGUAGES.find((l) => l.code === chatLanguage) ?? CHAT_LANGUAGES[0];

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <section
          aria-label="CreditGuard AI Assistant"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[440px] h-[610px] max-h-[84vh] bg-white border border-[#EAE0D2] rounded-2xl shadow-[0_18px_48px_rgba(36,22,18,0.16)] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-[#241612] text-white px-3.5 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {canGoBack && (
                <button
                  type="button"
                  onClick={handleBackNavigation}
                  title={view === 'history' ? ui.backToChat : ui.historyTitle}
                  aria-label={view === 'history' ? ui.backToChat : ui.historyTitle}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#F5EDE0] hover:text-white bg-[#39241E] hover:bg-[#4B3028] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{backButtonLabel}</span>
                </button>
              )}
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold tracking-tight truncate text-white">
                  {view === 'history'
                    ? ui.historyTitle
                    : activeSessionTitle
                      ? activeSessionTitle
                      : ui.assistantTitle}
                </h2>
                <p className="text-[11px] text-[#D7C6B9] truncate">
                  {view === 'history'
                    ? sessions.length === 1
                      ? ui.savedCountSingle
                      : `${sessions.length} ${ui.savedCountPlural}`
                    : ui.assistantSubtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (view === 'history') {
                    setView('chat');
                  } else {
                    setView('history');
                    void fetchSessions();
                  }
                }}
                title={ui.historyTitle}
                aria-label={ui.historyTitle}
                aria-pressed={view === 'history'}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'history'
                    ? 'bg-[#7A1F2B] text-white'
                    : 'text-[#D7C6B9] hover:text-white hover:bg-[#39241E]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                {sessions.length > 0 && (
                  <span className="tabular-nums text-[11px]">{sessions.length}</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleNewChat}
                title={ui.newChat}
                aria-label={ui.newChat}
                className="p-1.5 text-[#D7C6B9] hover:text-white hover:bg-[#39241E] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                title={ui.closeButton}
                aria-label={ui.closeButton}
                className="p-1.5 text-[#D7C6B9] hover:text-white hover:bg-[#39241E] rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Native-Script Multilingual Selector Bar */}
          <div className="px-3 py-2 bg-[#FAF4EB] border-b border-[#EAE0D2] shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <Globe className="w-3.5 h-3.5 text-[#7A1F2B] shrink-0" aria-hidden="true" />
              {CHAT_LANGUAGES.map((langOpt) => {
                const isSelected = langOpt.code === chatLanguage;
                return (
                  <button
                    key={langOpt.code}
                    type="button"
                    onClick={() => handleSelectChatLanguage(langOpt.code)}
                    aria-pressed={isSelected}
                    title={`${langOpt.englishName} (${langOpt.nativeLabel})`}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#7A1F2B] text-white shadow-xs'
                        : 'bg-white text-[#4A3730] border border-[#E6DAC8] hover:border-[#7A1F2B]/50 hover:text-[#7A1F2B]'
                    }`}
                  >
                    {langOpt.nativeLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {view === 'history' ? (
            <>
              {/* History List Body */}
              <div className="flex-1 overflow-y-auto bg-white">
                <div className="px-4 py-2.5 border-b border-[#EFE6D8] bg-[#FAF4EB] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#5C4740]">
                    {ui.savedConversations}
                  </span>
                  <button
                    type="button"
                    onClick={handleNewChat}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A1F2B] hover:text-[#641822] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{ui.newChat}</span>
                  </button>
                </div>

                {error && (
                  <div className="m-3 p-3 rounded-xl bg-[#FEF3F2] border border-[#F6C8C5] text-xs text-[#8E1C14]">
                    {error}
                  </div>
                )}

                {sessionsLoading && sessions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#877168]">
                    {ui.loadingHistory}
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-[#241612]">
                      {ui.noHistoryTitle}
                    </p>
                    <p className="text-xs text-[#6E5850] leading-relaxed">
                      {ui.noHistoryBody}
                    </p>
                    <button
                      type="button"
                      onClick={handleNewChat}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{ui.startConversation}</span>
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0E7DA]">
                    {sessions.map((session) => {
                      const isActive = session.id === activeSessionId;
                      const isOpening = sessionLoadingId === session.id;
                      const sessLang = CHAT_LANGUAGES.find((l) => l.code === session.language);
                      return (
                        <div
                          key={session.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => void openSavedSession(session.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              void openSavedSession(session.id);
                            }
                          }}
                          className={`px-4 py-3 text-left transition-colors cursor-pointer ${
                            isActive ? 'bg-[#7A1F2B]/[0.06]' : 'hover:bg-[#FAF4EB]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-semibold text-[#241612] truncate">
                                  {session.title}
                                </p>
                                {isActive && (
                                  <span className="text-[10px] font-semibold text-[#7A1F2B] whitespace-nowrap shrink-0">
                                    {ui.currentBadge}
                                  </span>
                                )}
                              </div>
                              {session.last_message_preview && (
                                <p className="mt-1 text-xs text-[#6E5850] line-clamp-2 leading-snug">
                                  {session.last_message_preview}
                                </p>
                              )}
                              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#877168] tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {formatSessionTimestamp(session.updated_at)}
                                </span>
                                {sessLang && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{sessLang.nativeLabel}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>{session.message_count}</span>
                                {isOpening && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#7A1F2B] font-medium">
                                      {ui.opening}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => void handleDeleteSession(e, session.id)}
                              title="Delete conversation"
                              aria-label={`Delete conversation ${session.title}`}
                              className="p-1.5 text-[#877168] hover:text-[#B42318] hover:bg-[#FEF3F2] rounded-lg transition-colors shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* History Footer */}
              <div className="p-3 border-t border-[#EFE6D8] bg-[#FAF4EB] flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setView('chat')}
                  className="inline-flex items-center justify-center gap-1.5 flex-1 px-3 py-2 text-xs font-semibold text-[#241612] bg-white hover:bg-[#F5EDE0] border border-[#E5D8C5] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{ui.backToChat}</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="inline-flex items-center justify-center gap-1.5 flex-1 px-3 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{ui.newConversation}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Messages Body */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
                {messages.length === 0 ? (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-[#FBF5EC] border border-[#EAE0D2]">
                      <p className="text-xs font-semibold text-[#241612]">
                        {ui.welcomeTitle}
                      </p>
                      <p className="mt-1 text-xs text-[#5C4740] leading-relaxed">
                        {ui.welcomeBody}
                      </p>
                    </div>

                    {sessions.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-medium text-[#877168]">
                            {ui.recentConversations}
                          </p>
                          <button
                            type="button"
                            onClick={() => setView('history')}
                            className="text-xs font-semibold text-[#7A1F2B] hover:text-[#641822] cursor-pointer"
                          >
                            {ui.viewAll} ({sessions.length})
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {sessions.slice(0, 3).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => void openSavedSession(s.id)}
                              className="w-full text-left px-3 py-2 bg-[#FAF4EB] hover:bg-[#F3E9DB] border border-[#EAE0D2] rounded-xl transition-colors flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="text-xs font-medium text-[#241612] truncate">
                                {s.title}
                              </span>
                              <span className="text-[11px] text-[#877168] tabular-nums whitespace-nowrap shrink-0">
                                {formatSessionTimestamp(s.updated_at)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[#877168]">{ui.tryAsking}</p>
                      <div className="space-y-2">
                        {ui.starterPrompts.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => void sendMessage(prompt)}
                            className="w-full text-left px-3 py-2.5 text-xs text-[#241612] bg-white hover:bg-[#FAF4EB] border border-[#EAE0D2] hover:border-[#7A1F2B]/40 rounded-xl transition-colors leading-snug cursor-pointer"
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      {m.role === 'user' ? (
                        <div className="max-w-[85%] rounded-xl px-3.5 py-2.5 bg-[#7A1F2B] text-white text-xs leading-relaxed whitespace-pre-wrap">
                          {m.text}
                        </div>
                      ) : (
                        <div className="max-w-[92%] rounded-xl px-3.5 py-3 bg-[#FAF4EB] border border-[#EAE0D2] space-y-2">
                          <FormattedReply text={m.text} />
                          <div className="pt-1.5 border-t border-[#E6DAC8] flex items-center justify-between text-[11px] text-[#877168]">
                            <span>{ui.aiLabel}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyReply(m.id, m.text)}
                              className="inline-flex items-center gap-1 text-[#6E5850] hover:text-[#241612] transition-colors cursor-pointer"
                            >
                              {copiedId === m.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[#157347]" />
                                  <span className="text-[#157347] font-medium">{ui.copied}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>{ui.copy}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}

                {loading && (
                  <div className="flex items-start">
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF4EB] border border-[#EAE0D2] text-xs text-[#6E5850]">
                      {ui.thinking}
                    </div>
                  </div>
                )}

                {error && (
                  <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#F6C8C5] text-xs text-[#8E1C14] leading-relaxed">
                    {error}
                  </div>
                )}
              </div>

              {/* Input Composer */}
              <form
                onSubmit={handleSubmit}
                className="p-3 border-t border-[#EFE6D8] bg-[#FAF4EB] space-y-1.5 shrink-0"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E5850] px-0.5">
                  <span className="truncate">
                    {ui.languageHint}{' '}
                    <strong className="font-semibold text-[#7A1F2B]">
                      {activeLangMeta.nativeLabel}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#7A1F2B] font-medium whitespace-nowrap shrink-0">
                    <Mic className="w-3 h-3" aria-hidden="true" />
                    <span>{ui.micAnyLanguageHint}</span>
                  </span>
                </div>

                {isRecording ? (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FEF3F2] border border-[#F6C8C5] rounded-xl">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-[#B42318] animate-pulse shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-[#8E1C14] truncate">
                        {ui.micListening}
                      </span>
                      <span className="text-xs font-mono font-semibold text-[#B42318] tabular-nums shrink-0">
                        {formatRecordingTimer(recordingSeconds)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={cancelVoiceRecording}
                        aria-label={ui.micCancel}
                        title={ui.micCancel}
                        className="px-2 py-1.5 text-[11px] font-medium text-[#5C4740] hover:text-[#241612] bg-white border border-[#DFD2C0] rounded-lg transition-colors cursor-pointer"
                      >
                        {ui.micCancel}
                      </button>
                      <button
                        type="button"
                        onClick={stopVoiceRecording}
                        aria-label={ui.micStop}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#B42318] hover:bg-[#911C13] rounded-lg transition-colors cursor-pointer"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>{ui.micStop}</span>
                      </button>
                    </div>
                  </div>
                ) : isTranscribing ? (
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-white border border-[#DFD2C0] rounded-xl text-xs text-[#5C4740]">
                    <Loader2 className="w-4 h-4 text-[#7A1F2B] animate-spin shrink-0" />
                    <span>{ui.micTranscribing}</span>
                  </div>
                ) : (
                  <div className="flex items-end gap-2">
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={ui.placeholder}
                      aria-label={ui.placeholder}
                      className="flex-1 resize-none px-3 py-2 text-xs bg-white text-[#241612] border border-[#DFD2C0] rounded-xl focus:outline-none focus:border-[#7A1F2B] max-h-24 leading-relaxed"
                    />
                    <button
                      type="button"
                      onClick={() => void startVoiceRecording()}
                      disabled={loading || isTranscribing}
                      title={ui.micStart}
                      aria-label={ui.micStart}
                      className="inline-flex items-center justify-center px-2.5 py-2 bg-white hover:bg-[#F5EDE0] text-[#7A1F2B] border border-[#DFD2C0] hover:border-[#7A1F2B] rounded-xl transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                    <button
                      type="submit"
                      disabled={loading || isTranscribing || !input.trim()}
                      aria-label="Send message"
                      className="inline-flex items-center justify-center px-3 py-2 bg-[#7A1F2B] hover:bg-[#641822] text-white rounded-xl transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </form>
            </>
          )}
        </section>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? ui.closeButton : ui.openButton}
        className="inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl shadow-[0_8px_24px_rgba(122,31,43,0.28)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {open ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
        <span>{open ? ui.closeButton : ui.openButton}</span>
      </button>
    </div>
  );
}
