import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatCurrency } from '../utils/calculations';
import { getOptimizedMediaUrl } from '../utils/cloudinary';
import { convertInrToBdt, formatBdt } from '../utils/region';
import {
  BrowserSpeechRecognition,
  cancelSpeechSynthesis,
  getGgLanguageOption,
  getSpeechRecognitionConstructor,
  getSpeechRecognitionLocale,
  getWelcomeMessage,
  GG_AI_LANGUAGE_OPTIONS,
  GG_LANGUAGE_PROMPT_HI,
  GgAssistantResult,
  GgConversationMemory,
  GgGenderFilter,
  GgPriceRangeFilter,
  GgScreenContext,
  GgVoiceLanguage,
  GgVoiceProductItem,
  isSupportedGgLanguage,
  processGgAiVoiceQuery,
  speakAssistantReply,
  supportsBrowserSpeechSynthesis,
} from '../utils/ggVoiceAssistant';
import {
  getAdaptiveQuickPrompts,
  recordGgAiProductSelection,
} from '../utils/ggAiLearningEngine';

const GG_AI_LOCAL_LANG_KEY = 'gg_ai_selected_language_v1';
const GG_AI_SESSION_LANG_KEY = 'gg_ai_session_language_v1';

function readSavedLanguage(storage: 'local' | 'session'): GgVoiceLanguage | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw =
      storage === 'session'
        ? sessionStorage.getItem(GG_AI_SESSION_LANG_KEY)
        : localStorage.getItem(GG_AI_LOCAL_LANG_KEY);
    return isSupportedGgLanguage(raw) ? raw : null;
  } catch {
    return null;
  }
}

function persistSelectedLanguage(code: GgVoiceLanguage): void {
  try {
    localStorage.setItem(GG_AI_LOCAL_LANG_KEY, code);
  } catch {
    // ignore storage errors
  }
  try {
    sessionStorage.setItem(GG_AI_SESSION_LANG_KEY, code);
  } catch {
    // ignore storage errors
  }
}

async function compressAssistantImageFile(file: File): Promise<{
  dataUrl: string;
  base64: string;
  mimeType: string;
}> {
  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read uploaded image.'));
      el.src = rawUrl;
    });
    const maxEdge = 768;
    const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, width, height);
    const mimeType = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, 0.78);
    const base64 = dataUrl.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    return { dataUrl, base64, mimeType };
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}

interface GgAiAssistantModalProps<T extends GgVoiceProductItem> {
  open: boolean;
  onClose: () => void;
  minimized?: boolean;
  onMinimizedChange?: (next: boolean) => void;
  screenContext?: GgScreenContext;
  catalogItems: T[];
  currencySymbol: string;
  isBangladesh: boolean;
  bdtRate: number;
  onSelectProduct: (item: T) => void;
  onApplySearchFilters: (payload: {
    action: GgAssistantResult<T>['action'];
    searchQuery: string;
    category?: string;
    gender?: GgGenderFilter;
    priceRange?: GgPriceRangeFilter;
  }) => void;
}

interface ChatMessageEntry<T extends GgVoiceProductItem> {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
  lang: GgVoiceLanguage;
  isError?: boolean;
  result?: GgAssistantResult<T>;
}

export function GgAiAssistantModal<T extends GgVoiceProductItem>({
  open,
  onClose,
  minimized,
  onMinimizedChange,
  screenContext,
  catalogItems,
  currencySymbol,
  isBangladesh,
  bdtRate,
  onSelectProduct,
  onApplySearchFilters,
}: GgAiAssistantModalProps<T>) {
  const [language, setLanguage] = useState<GgVoiceLanguage>(
    () => readSavedLanguage('session') || readSavedLanguage('local') || 'hi-IN'
  );
  const [hasSelectedLanguage, setHasSelectedLanguage] = useState<boolean>(
    () => Boolean(readSavedLanguage('session'))
  );
  const [showLanguageSelector, setShowLanguageSelector] = useState<boolean>(
    () => !readSavedLanguage('session')
  );
  const [internalMinimized, setInternalMinimized] = useState(false);
  const [continuousVoiceMode, setContinuousVoiceMode] = useState(false);
  const [shareScreenContext, setShareScreenContext] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [micError, setMicError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [learningTick, setLearningTick] = useState(0);
  const [messages, setMessages] = useState<ChatMessageEntry<T>[]>(() => {
    const initialLang =
      readSavedLanguage('session') || readSavedLanguage('local') || 'hi-IN';
    return [
      {
        id: 'welcome-init',
        role: 'assistant',
        text: getWelcomeMessage(initialLang),
        lang: initialLang,
      },
    ];
  });

  const isMinimized = typeof minimized === 'boolean' ? minimized : internalMinimized;
  const setMinimized = (next: boolean) => {
    if (onMinimizedChange) {
      onMinimizedChange(next);
    } else {
      setInternalMinimized(next);
    }
  };

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const hasUserInteractedRef = useRef(false);
  const conversationMemoryRef = useRef<GgConversationMemory>({ turnCount: 0 });
  const restartListeningTimerRef = useRef<number | null>(null);
  const lastNoSpeechRef = useRef(false);

  const openRef = useRef(open);
  openRef.current = open;
  const languageRef = useRef(language);
  languageRef.current = language;
  const voiceMutedRef = useRef(voiceMuted);
  voiceMutedRef.current = voiceMuted;
  const isMinimizedRef = useRef(isMinimized);
  isMinimizedRef.current = isMinimized;
  const showLanguageSelectorRef = useRef(showLanguageSelector);
  showLanguageSelectorRef.current = showLanguageSelector;
  const continuousVoiceRef = useRef(continuousVoiceMode);
  continuousVoiceRef.current = continuousVoiceMode;
  const shareScreenRef = useRef(shareScreenContext);
  shareScreenRef.current = shareScreenContext;
  const isListeningRef = useRef(isListening);
  isListeningRef.current = isListening;
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;
  const isProcessingRef = useRef(isProcessing);
  isProcessingRef.current = isProcessing;
  const screenContextRef = useRef<GgScreenContext | undefined>(screenContext);
  screenContextRef.current = screenContext;
  const attachedImageRef = useRef(attachedImage);
  attachedImageRef.current = attachedImage;

  const speechSupported = Boolean(getSpeechRecognitionConstructor());
  const ttsSupported = supportsBrowserSpeechSynthesis();
  const activeLanguageOption = useMemo(
    () => getGgLanguageOption(language),
    [language]
  );

  const clearRestartTimer = () => {
    if (restartListeningTimerRef.current !== null) {
      window.clearTimeout(restartListeningTimerRef.current);
      restartListeningTimerRef.current = null;
    }
  };

  const stopRecognition = (disableContinuous = false) => {
    clearRestartTimer();
    if (disableContinuous) {
      continuousVoiceRef.current = false;
      setContinuousVoiceMode(false);
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onstart = null;
        recognitionRef.current.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }
    isListeningRef.current = false;
    setIsListening(false);
  };

  const scheduleContinuousMicRestart = (delayMs = 280) => {
    clearRestartTimer();
    if (
      !openRef.current ||
      showLanguageSelectorRef.current ||
      !continuousVoiceRef.current ||
      isListeningRef.current ||
      isSpeakingRef.current ||
      isProcessingRef.current
    ) {
      return;
    }
    restartListeningTimerRef.current = window.setTimeout(() => {
      restartListeningTimerRef.current = null;
      if (
        openRef.current &&
        !showLanguageSelectorRef.current &&
        continuousVoiceRef.current &&
        !isListeningRef.current &&
        !isSpeakingRef.current &&
        !isProcessingRef.current
      ) {
        startRecognitionInternal();
      }
    }, delayMs);
  };

  const triggerSpeakReply = (text: string, lang: GgVoiceLanguage) => {
    clearRestartTimer();
    stopRecognition(false);
    speakAssistantReply(text, lang, {
      onStart: () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
      },
      onEnd: () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        scheduleContinuousMicRestart(280);
      },
      onError: () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        scheduleContinuousMicRestart(280);
      },
    });
  };

  useEffect(() => {
    if (!open) {
      stopRecognition(true);
      cancelSpeechSynthesis();
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setInterimTranscript('');
      setMicError('');
      attachedImageRef.current = null;
      setAttachedImage(null);
      setMinimized(false);
      return;
    }

    // Always show Hindi language selector screen first if no language has been picked this session
    if (!readSavedLanguage('session')) {
      setShowLanguageSelector(true);
    }

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isMinimizedRef.current) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      stopRecognition(true);
      cancelSpeechSynthesis();
      isSpeakingRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose]);

  useEffect(() => {
    if (!open || showLanguageSelector || isMinimized) return;
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, open, showLanguageSelector, isMinimized, interimTranscript, isProcessing]);

  const handleToggleMute = () => {
    setVoiceMuted((prev) => {
      const next = !prev;
      voiceMutedRef.current = next;
      if (next) {
        cancelSpeechSynthesis();
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        scheduleContinuousMicRestart(260);
      }
      return next;
    });
  };

  const handleResetChat = (
    nextLang: GgVoiceLanguage = language,
    shouldSpeak = false
  ) => {
    stopRecognition(false);
    cancelSpeechSynthesis();
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setInterimTranscript('');
    setTextInput('');
    attachedImageRef.current = null;
    setAttachedImage(null);
    setMicError('');
    hasUserInteractedRef.current = false;
    conversationMemoryRef.current = { turnCount: 0 };
    const nextWelcome = getWelcomeMessage(nextLang);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: nextWelcome,
        lang: nextLang,
      },
    ]);
    if (shouldSpeak && !voiceMutedRef.current && ttsSupported) {
      triggerSpeakReply(nextWelcome, nextLang);
    } else {
      scheduleContinuousMicRestart(280);
    }
  };

  const handleSelectLanguage = (chosenLang: GgVoiceLanguage) => {
    persistSelectedLanguage(chosenLang);
    languageRef.current = chosenLang;
    setLanguage(chosenLang);
    setHasSelectedLanguage(true);
    showLanguageSelectorRef.current = false;
    setShowLanguageSelector(false);
    handleResetChat(chosenLang, true);
  };

  const handleOpenLanguageSelector = () => {
    stopRecognition(true);
    cancelSpeechSynthesis();
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setMicError('');
    showLanguageSelectorRef.current = true;
    setShowLanguageSelector(true);
  };

  const runAssistantQuery = async (
    rawQuery: string,
    targetLang: GgVoiceLanguage = languageRef.current
  ) => {
    const clean = rawQuery.trim();
    const pendingImg = attachedImageRef.current;
    if (!clean && !pendingImg) return;

    clearRestartTimer();
    stopRecognition(false);
    cancelSpeechSynthesis();
    isSpeakingRef.current = false;
    setIsSpeaking(false);

    const isFirstInteraction = !hasUserInteractedRef.current;
    hasUserInteractedRef.current = true;

    const recentHistory = messages
      .filter((m) => !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        text: clean || 'Analyze this uploaded photo',
        imageDataUrl: pendingImg?.dataUrl,
        lang: targetLang,
      },
    ]);
    setTextInput('');
    setAttachedImage(null);
    attachedImageRef.current = null;
    setInterimTranscript('');
    isProcessingRef.current = true;
    setIsProcessing(true);
    setMicError('');

    try {
      const evaluated = await processGgAiVoiceQuery({
        rawText: clean,
        language: targetLang,
        catalogItems,
        currencySymbol,
        isBangladesh,
        bdtRate,
        isFirstInteraction,
        conversationMemory: conversationMemoryRef.current,
        conversationHistory: recentHistory,
        screenContext: shareScreenRef.current ? screenContextRef.current : undefined,
        imageBase64: pendingImg?.base64,
        imageMimeType: pendingImg?.mimeType,
      });

      if (evaluated.updatedMemory && !evaluated.isError) {
        conversationMemoryRef.current = evaluated.updatedMemory;
      }
      setLearningTick((n) => n + 1);

      const assistantMsgId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          text: evaluated.displayReply,
          lang: evaluated.replyLanguage,
          isError: Boolean(evaluated.isError),
          result: evaluated,
        },
      ]);

      isProcessingRef.current = false;
      setIsProcessing(false);

      if (!voiceMutedRef.current && ttsSupported && evaluated.spokenReply) {
        triggerSpeakReply(evaluated.spokenReply, evaluated.replyLanguage);
      } else {
        scheduleContinuousMicRestart(280);
      }
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  };

  function startRecognitionInternal() {
    setMicError('');
    lastNoSpeechRef.current = false;

    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      continuousVoiceRef.current = false;
      setContinuousVoiceMode(false);
      setMicError(
        'Voice microphone input is unavailable in this browser. Type your message below.'
      );
      if (!isMinimizedRef.current) {
        inputRef.current?.focus();
      }
      return;
    }

    cancelSpeechSynthesis();
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    stopRecognition(false);

    try {
      const currentLang = languageRef.current;
      const recognition = new RecognitionCtor();
      recognition.lang = getSpeechRecognitionLocale(currentLang);
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let capturedTranscript = '';
      let submitted = false;

      recognition.onstart = () => {
        isListeningRef.current = true;
        setIsListening(true);
        setInterimTranscript('');
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = String(event.results[i]?.[0]?.transcript || '');
          if (event.results[i]?.isFinal) {
            finalText += transcript;
          } else {
            interim += transcript;
          }
        }
        const combined = (finalText || interim).trim();
        if (combined) {
          capturedTranscript = combined;
          setInterimTranscript(combined);
          setTextInput(combined);
        }
        if (finalText.trim() && !submitted) {
          submitted = true;
          stopRecognition(false);
          void runAssistantQuery(finalText.trim(), languageRef.current);
        }
      };

      recognition.onerror = (event) => {
        isListeningRef.current = false;
        setIsListening(false);
        const code = String(event?.error || '').toLowerCase();
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          continuousVoiceRef.current = false;
          setContinuousVoiceMode(false);
          if (navigator.permissions?.query) {
            void navigator.permissions
              .query({ name: 'microphone' as PermissionName })
              .then((st) => {
                if (st.state === 'granted') {
                  setMicError(
                    'Microphone permission is allowed, but speech recognition was blocked by another app or OS voice setting. Close other audio apps or type below.'
                  );
                } else {
                  setMicError(
                    'Microphone permission is blocked. Allow Microphone in your browser site settings or type below.'
                  );
                }
              })
              .catch(() => {
                setMicError(
                  'Microphone access is blocked. Allow mic access in browser settings or type below.'
                );
              });
          } else {
            setMicError(
              'Microphone access is blocked. Allow mic access in browser settings or type below.'
            );
          }
        } else if (code === 'language-not-supported') {
          continuousVoiceRef.current = false;
          setContinuousVoiceMode(false);
          setMicError(
            `Browser speech recognition does not support ${getGgLanguageOption(languageRef.current).label} on this device. Please type your message below.`
          );
        } else if (code === 'no-speech') {
          if (continuousVoiceRef.current) {
            lastNoSpeechRef.current = true;
          } else {
            setMicError('No voice heard. Tap the microphone and speak clearly.');
          }
        } else if (code === 'network') {
          continuousVoiceRef.current = false;
          setContinuousVoiceMode(false);
          setMicError(
            'Browser speech service needs internet access. You can still type below.'
          );
        } else if (code && code !== 'aborted') {
          continuousVoiceRef.current = false;
          setContinuousVoiceMode(false);
          setMicError('Could not capture voice right now. Please type below.');
        }
      };

      recognition.onend = () => {
        isListeningRef.current = false;
        setIsListening(false);
        recognitionRef.current = null;
        if (capturedTranscript && !submitted) {
          submitted = true;
          void runAssistantQuery(capturedTranscript, languageRef.current);
          return;
        }
        if (
          openRef.current &&
          !showLanguageSelectorRef.current &&
          continuousVoiceRef.current &&
          !isSpeakingRef.current &&
          !isProcessingRef.current
        ) {
          scheduleContinuousMicRestart(lastNoSpeechRef.current ? 320 : 450);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      isListeningRef.current = false;
      setIsListening(false);
      continuousVoiceRef.current = false;
      setContinuousVoiceMode(false);
      setMicError('Could not start voice microphone. Please type your message below.');
      if (!isMinimizedRef.current) {
        inputRef.current?.focus();
      }
    }
  }

  const handleToggleListening = () => {
    setMicError('');
    if (isListeningRef.current || continuousVoiceRef.current) {
      stopRecognition(true);
      return;
    }
    continuousVoiceRef.current = true;
    setContinuousVoiceMode(true);
    if (showLanguageSelectorRef.current && hasSelectedLanguage) {
      showLanguageSelectorRef.current = false;
      setShowLanguageSelector(false);
    }
    startRecognitionInternal();
  };

  const handleImageFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMicError('');
    try {
      const compressed = await compressAssistantImageFile(file);
      const nextImg = {
        ...compressed,
        name: file.name || 'photo.jpg',
      };
      attachedImageRef.current = nextImg;
      setAttachedImage(nextImg);
      inputRef.current?.focus();
    } catch {
      setMicError('Could not read the selected image. Please try another photo.');
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() && !attachedImageRef.current) return;
    stopRecognition(false);
    void runAssistantQuery(textInput.trim(), language);
  };

  const handleApplyResultToStorefront = (res: GgAssistantResult<T>) => {
    cancelSpeechSynthesis();
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    onApplySearchFilters({
      action: res.action === 'alternatives' ? 'search' : res.action,
      searchQuery:
        res.isAlternativeRecommendation && res.detectedCategory
          ? ''
          : res.appliedSearchQuery,
      category: res.detectedCategory,
      gender: res.detectedGender,
      priceRange: res.detectedPriceRange,
    });
    setMinimized(true);
  };

  const quickPrompts = useMemo(
    () => getAdaptiveQuickPrompts(language),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, learningTick]
  );

  const minimizedStatusText = useMemo(() => {
    if (isListening) {
      return interimTranscript ? `“${interimTranscript}”` : 'Hands-Free · Listening...';
    }
    if (isProcessing) return 'Thinking...';
    if (isSpeaking) return 'Speaking...';
    if (continuousVoiceMode) return 'Hands-Free · Ready';
    if (shareScreenContext && screenContext?.viewingProduct?.name) {
      return `Viewing: ${screenContext.viewingProduct.name}`;
    }
    if (
      shareScreenContext &&
      screenContext?.activeCategory &&
      screenContext.activeCategory !== 'ALL'
    ) {
      return `Browsing: ${screenContext.activeCategory}`;
    }
    return `Active · ${activeLanguageOption.label}`;
  }, [
    isListening,
    interimTranscript,
    isProcessing,
    isSpeaking,
    continuousVoiceMode,
    shareScreenContext,
    screenContext,
    activeLanguageOption.label,
  ]);

  if (!open) return null;

  if (isMinimized) {
    return (
      <div
        className="no-print fixed bottom-4 right-4 z-[70] max-w-[calc(100vw-2rem)] sm:max-w-[360px]"
        role="region"
        aria-label="Glamour Galleria Floating Companion"
      >
        <div className="flex items-center gap-2 rounded-2xl border border-[#D8B4FE] bg-white/95 backdrop-blur-md px-3 py-2 shadow-2xl">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Expand Glamour Galleria Companion"
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <span
              className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#7E22CE] to-[#DB2777] text-white shrink-0 ${
                isListening ? 'ring-2 ring-[#F9A8D4] animate-pulse' : ''
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-[#1F122B] truncate">
                Glamour Galleria
              </span>
              <span className="block text-[11px] font-medium text-[#7E22CE] truncate">
                {minimizedStatusText}
              </span>
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleToggleListening}
              aria-label={
                continuousVoiceMode || isListening
                  ? 'Pause hands-free microphone'
                  : 'Enable hands-free microphone'
              }
              title={
                continuousVoiceMode || isListening
                  ? 'Pause hands-free voice'
                  : 'Enable hands-free voice'
              }
              className={`inline-flex items-center justify-center w-8 h-8 rounded-xl transition-colors cursor-pointer ${
                isListening || continuousVoiceMode
                  ? 'bg-[#DB2777] text-white ring-2 ring-[#FBCFE8]'
                  : 'border border-[#E6D9EE] bg-[#FAF5FF] text-[#7E22CE] hover:border-[#9333EA]'
              }`}
            >
              {isListening || continuousVoiceMode ? (
                <Mic className="w-4 h-4" />
              ) : (
                <MicOff className="w-4 h-4" />
              )}
            </button>

            {ttsSupported && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={voiceMuted ? 'Unmute voice output' : 'Mute voice output'}
                title={voiceMuted ? 'Unmute voice' : 'Mute voice'}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                  voiceMuted
                    ? 'border-[#E6D9EE] bg-white text-[#6B5B7B]'
                    : 'border-[#F9A8D4] bg-[#FDF2F8] text-[#9D174D]'
                }`}
              >
                {voiceMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMinimized(false)}
              aria-label="Expand Glamour Galleria Companion"
              title="Expand chat"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl border border-[#E6D9EE] bg-white text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Glamour Galleria Companion"
              title="Close"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl border border-[#E6D9EE] bg-white text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gg-ai-assistant-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#EFE2F5] bg-white shadow-2xl overflow-hidden flex flex-col h-[86vh] sm:h-[80vh] max-h-[700px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[#EFE2F5] bg-[#FDF9FC] shrink-0">
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7E22CE] to-[#DB2777] text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="gg-ai-assistant-title"
                  className="text-sm sm:text-base font-bold text-[#1F122B] truncate"
                >
                  Glamour Galleria
                </h2>
                <p className="text-[11px] text-[#6B5B7B] truncate">
                  {showLanguageSelector
                    ? 'भाषा चुनें · Select language'
                    : continuousVoiceMode
                    ? `Hands-Free Voice · ${activeLanguageOption.label}`
                    : `Store Companion · ${activeLanguageOption.label}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {ttsSupported && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={voiceMuted ? 'Unmute voice output' : 'Mute voice output'}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 min-h-[36px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    voiceMuted
                      ? 'border-[#E6D9EE] bg-white text-[#6B5B7B]'
                      : 'border-[#F9A8D4] bg-[#FDF2F8] text-[#9D174D]'
                  }`}
                >
                  {voiceMuted ? (
                    <VolumeX className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="hidden xs:inline sm:inline">
                    {voiceMuted ? 'Muted' : isSpeaking ? 'Speaking' : 'Voice On'}
                  </span>
                </button>
              )}
              {!showLanguageSelector && (
                <button
                  type="button"
                  onClick={() => handleResetChat(language, true)}
                  aria-label="Reset conversation"
                  title="Reset conversation"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E6D9EE] bg-white text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize Glamour Galleria Companion"
                title="Minimize"
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#E6D9EE] bg-white px-2.5 h-9 text-xs font-semibold text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Minimize</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Glamour Galleria Companion"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E6D9EE] bg-white text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Header Language Bar + Optional Screen View Toggle */}
          {!showLanguageSelector ? (
            <div className="px-4 pb-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#6B5B7B] truncate">
                Active: <strong className="text-[#4A3B59]">{activeLanguageOption.label}</strong>
                {shareScreenContext && screenContext?.viewingProduct?.name ? (
                  <span className="ml-1.5 text-[#7E22CE]">
                    · Viewing {screenContext.viewingProduct.name}
                  </span>
                ) : null}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = !shareScreenContext;
                    shareScreenRef.current = next;
                    setShareScreenContext(next);
                  }}
                  aria-label={
                    shareScreenContext
                      ? 'Disable screen context sharing'
                      : 'Enable screen context sharing'
                  }
                  title={
                    shareScreenContext
                      ? 'Screen viewing enabled (click to turn off)'
                      : 'Screen viewing off (click to allow reading open store screen)'
                  }
                  className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    shareScreenContext
                      ? 'border-[#D8B4FE] bg-[#FAF5FF] text-[#6D28D9]'
                      : 'border-[#E6D9EE] bg-white text-[#6B5B7B]'
                  }`}
                >
                  {shareScreenContext ? (
                    <Eye className="w-3 h-3 shrink-0" />
                  ) : (
                    <EyeOff className="w-3 h-3 shrink-0" />
                  )}
                  <span className="hidden xs:inline sm:inline">
                    {shareScreenContext ? 'Screen On' : 'Screen Off'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenLanguageSelector}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8B4FE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#6D28D9] hover:border-[#9333EA] hover:bg-[#FAF5FF] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>भाषा बदलें / Language</span>
                </button>
              </div>
            </div>
          ) : hasSelectedLanguage ? (
            <div className="px-4 pb-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#6B5B7B] truncate">
                Current: <strong className="text-[#4A3B59]">{activeLanguageOption.label}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  showLanguageSelectorRef.current = false;
                  setShowLanguageSelector(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E6D9EE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Back to Chat</span>
              </button>
            </div>
          ) : null}
        </div>

        {showLanguageSelector ? (
          /* Initial Language Selector Screen (Hindi Prompt + 23 Native Script Language Buttons) */
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-[#FDFBFE]">
            <div className="rounded-2xl border border-[#EFE2F5] bg-white p-3.5 shadow-xs space-y-1">
              <p className="text-sm sm:text-base font-bold text-[#1F122B] leading-snug">
                {GG_LANGUAGE_PROMPT_HI}
              </p>
              <p className="text-[11px] sm:text-xs text-[#6B5B7B]">
                अपनी भाषा चुनते ही GG AI उसी भाषा में बात करेगा और आवाज़ सुनाएगा।
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pb-2">
              {GG_AI_LANGUAGE_OPTIONS.map((opt) => {
                const isSelected = hasSelectedLanguage && language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    dir="auto"
                    aria-label={opt.englishName}
                    onClick={() => handleSelectLanguage(opt.code)}
                    className={`min-h-[46px] rounded-xl border px-3 py-2 text-left text-xs sm:text-[13px] font-semibold transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                      isSelected
                        ? 'border-[#9333EA] bg-[#FAF5FF] text-[#6D28D9] ring-1 ring-[#D8B4FE]'
                        : 'border-[#E6D9EE] bg-white text-[#1F122B] hover:border-[#C084FC] hover:bg-[#FDF9FC]'
                    }`}
                  >
                    <span className="leading-snug">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Conversation Feed */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-[#FDFBFE]">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div
                        dir="auto"
                        className="max-w-[82%] rounded-2xl rounded-br-sm bg-gradient-to-r from-[#7E22CE] to-[#DB2777] px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-xs space-y-2"
                      >
                        {msg.imageDataUrl && (
                          <img
                            src={msg.imageDataUrl}
                            alt="Uploaded visual query"
                            className="max-h-36 w-auto rounded-xl border border-white/30 object-cover"
                          />
                        )}
                        <div className="whitespace-pre-line">{msg.text}</div>
                      </div>
                    </div>
                  );
                }

                const res = msg.result;
                return (
                  <div key={msg.id} className="space-y-2.5">
                    <div className="flex justify-start">
                      <div
                        className={`max-w-[92%] rounded-2xl rounded-bl-sm border px-3.5 py-2.5 space-y-2 shadow-xs ${
                          msg.isError
                            ? 'border-[#FDBA74] bg-[#FFF7ED]'
                            : 'border-[#EFE2F5] bg-white'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-2 text-[11px] font-semibold ${
                            msg.isError ? 'text-[#C2410C]' : 'text-[#7E22CE]'
                          }`}
                        >
                          <span>Glamour Galleria</span>
                          {ttsSupported && !voiceMuted && (
                            <button
                              type="button"
                              onClick={() =>
                                triggerSpeakReply(res?.spokenReply || msg.text, msg.lang)
                              }
                              className="inline-flex items-center gap-1 text-[#DB2777] hover:underline cursor-pointer"
                            >
                              <Volume2 className="w-3 h-3" />
                              <span>Listen</span>
                            </button>
                          )}
                        </div>

                        <p
                          dir="auto"
                          className="text-xs sm:text-sm text-[#1F122B] leading-relaxed whitespace-pre-line"
                        >
                          {msg.text}
                        </p>

                        {res &&
                          (res.action === 'search' ||
                            res.action === 'alternatives' ||
                            res.action === 'offers' ||
                            res.action === 'reset' ||
                            res.action === 'cart' ||
                            res.action === 'orders') && (
                            <div className="pt-0.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApplyResultToStorefront(res)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF5FF] border border-[#D8B4FE] px-3 py-1.5 text-[11px] font-bold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer"
                              >
                                <Search className="w-3 h-3" />
                                <span>
                                  {res.action === 'offers'
                                    ? 'View Offers on Storefront'
                                    : res.action === 'reset'
                                    ? 'Show Full Store'
                                    : res.action === 'cart'
                                    ? 'Open Cart'
                                    : res.action === 'orders'
                                    ? 'Open My Orders'
                                    : res.isAlternativeRecommendation && res.detectedCategory
                                    ? `Browse ${res.detectedCategory}`
                                    : `Show in Storefront (${res.totalMatchCount})`}
                                </span>
                              </button>
                            </div>
                          )}
                      </div>
                    </div>

                    {res && res.matchedProducts.length > 0 && (
                      <div className="space-y-1.5 pl-1">
                        <div className="text-[11px] font-bold text-[#5B4B6B]">
                          {res.isAlternativeRecommendation
                            ? 'Closely Matched In-Stock Alternatives'
                            : `In-Stock Matches (${res.totalMatchCount})`}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {res.matchedProducts.map((item) => {
                            const imgUrl =
                              item.imageDataUrls[0] || item.imageDataUrl || '';
                            const reasonText =
                              res.recommendedReasons[item.id] || item.category;
                            return (
                              <button
                                key={`${msg.id}-${item.id}`}
                                type="button"
                                onClick={() => {
                                  recordGgAiProductSelection(item.category);
                                  setLearningTick((n) => n + 1);
                                  cancelSpeechSynthesis();
                                  isSpeakingRef.current = false;
                                  setIsSpeaking(false);
                                  onSelectProduct(item);
                                  setMinimized(true);
                                  scheduleContinuousMicRestart(350);
                                }}
                                className="rounded-xl border border-[#EFE2F5] bg-white hover:border-[#9333EA] overflow-hidden text-left transition-colors cursor-pointer flex flex-col justify-between"
                              >
                                <div>
                                  <div className="aspect-square w-full bg-[#FDF9FC] border-b border-[#F4ECF8] flex items-center justify-center overflow-hidden">
                                    {imgUrl ? (
                                      <img
                                        src={getOptimizedMediaUrl(imgUrl, 'image')}
                                        alt={item.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <ShoppingBag className="w-6 h-6 text-[#C084FC]" />
                                    )}
                                  </div>
                                  <div className="p-2 space-y-0.5">
                                    <div className="text-[10px] font-medium text-[#7E22CE] truncate">
                                      {item.category}
                                    </div>
                                    <div className="text-xs font-bold text-[#1F122B] line-clamp-2 leading-snug">
                                      {item.name}
                                    </div>
                                    <div className="text-[10px] text-[#6B5B7B] truncate">
                                      {reasonText}
                                    </div>
                                  </div>
                                </div>
                                <div className="px-2 pb-2 pt-0.5 flex items-center justify-between gap-1">
                                  <span className="text-xs font-mono-num font-bold text-[#1F122B]">
                                    {isBangladesh
                                      ? formatBdt(convertInrToBdt(item.price, bdtRate))
                                      : formatCurrency(item.price, currencySymbol)}
                                  </span>
                                  <span className="text-[10px] font-bold text-[#DB2777]">
                                    View &rarr;
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {interimTranscript && (
                <div className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-[#FBCFE8] bg-[#FDF2F8] px-3.5 py-2 text-xs font-medium text-[#9D174D]">
                    Listening: &ldquo;{interimTranscript}&rdquo;
                  </div>
                </div>
              )}

              {isProcessing && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-sm border border-[#EFE2F5] bg-white px-3.5 py-2 text-xs font-medium text-[#6B5B7B] shadow-xs">
                    Glamour Galleria is thinking...
                  </div>
                </div>
              )}

              <div ref={threadEndRef} />
            </div>

            {/* Sticky Composer Footer: Quick Prompts + Hands-Free Mic + Text Input */}
            <div className="p-3 sm:p-3.5 border-t border-[#EFE2F5] bg-white space-y-2.5 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {/* Quick Sample Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => void runAssistantQuery(qp.query, language)}
                    className="rounded-lg border border-[#E6D9EE] bg-[#FAF5FF] px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>

              {micError ? (
                <p className="text-[11px] font-medium text-[#B45309] px-0.5">
                  {micError}
                </p>
              ) : continuousVoiceMode ? (
                <p className="text-[11px] font-medium text-[#7E22CE] px-0.5">
                  {isListening
                    ? 'Hands-free mic live — speak anytime (tap Mic to pause).'
                    : isSpeaking
                    ? 'Hands-free active — mic will resume after speaking.'
                    : 'Hands-free voice ready — tap Mic to pause.'}
                </p>
              ) : null}

              {attachedImage && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] px-2.5 py-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={attachedImage.dataUrl}
                      alt="Attached preview"
                      className="w-9 h-9 rounded-lg object-cover border border-[#E9D5FF] shrink-0"
                    />
                    <span className="text-[11px] font-semibold text-[#6D28D9] truncate">
                      Photo attached: {attachedImage.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      attachedImageRef.current = null;
                      setAttachedImage(null);
                    }}
                    aria-label="Remove attached photo"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-[#6B5B7B] hover:bg-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleTextSubmit} className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleToggleListening}
                  aria-label={
                    continuousVoiceMode || isListening
                      ? 'Pause hands-free microphone'
                      : 'Start hands-free voice chat'
                  }
                  title={
                    speechSupported
                      ? continuousVoiceMode || isListening
                        ? 'Tap to pause hands-free voice'
                        : 'Tap to start hands-free voice chat'
                      : 'Microphone unavailable in this browser'
                  }
                  className={`inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl shrink-0 transition-transform cursor-pointer ${
                    isListening || continuousVoiceMode
                      ? 'bg-[#DB2777] text-white scale-105 ring-2 ring-[#FBCFE8]'
                      : speechSupported
                      ? 'bg-gradient-to-br from-[#7E22CE] to-[#DB2777] text-white'
                      : 'bg-[#F3E8FF] text-[#7E22CE]'
                  }`}
                >
                  {isListening || continuousVoiceMode ? (
                    <MicOff className="w-5 h-5" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  aria-label="Upload photo to ask or match products"
                  title="Upload photo to ask Gemini or match store products"
                  className={`inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl border shrink-0 transition-colors cursor-pointer ${
                    attachedImage
                      ? 'border-[#DB2777] bg-[#FDF2F8] text-[#DB2777]'
                      : 'border-[#E6D9EE] bg-[#FAF5FF] text-[#7E22CE] hover:border-[#9333EA]'
                  }`}
                >
                  <ImagePlus className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  className="sr-only"
                />

                <input
                  ref={inputRef}
                  type="text"
                  dir="auto"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={
                    isListening
                      ? 'Listening hands-free...'
                      : 'Ask Glamour Galleria anything (general knowledge, photo, style, or orders)...'
                  }
                  aria-label="Message Glamour Galleria"
                  className="flex-1 min-w-0 rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3 py-2.5 text-xs sm:text-sm text-[#1F122B] placeholder:text-[#8E7C9E] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={(!textInput.trim() && !attachedImage) || isProcessing}
                  aria-label="Send message to Glamour Galleria"
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#7E22CE] to-[#DB2777] px-3 sm:px-3.5 min-h-[40px] sm:min-h-[44px] text-xs font-bold text-white disabled:opacity-45 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

