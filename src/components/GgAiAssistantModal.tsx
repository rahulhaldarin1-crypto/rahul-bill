import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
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
  getSpeechRecognitionConstructor,
  GgAssistantResult,
  GgGenderFilter,
  GgPriceRangeFilter,
  GgVoiceLanguage,
  GgVoiceProductItem,
  processGgAiVoiceQuery,
  speakAssistantReply,
  supportsBrowserSpeechSynthesis,
} from '../utils/ggVoiceAssistant';

interface GgAiAssistantModalProps<T extends GgVoiceProductItem> {
  open: boolean;
  onClose: () => void;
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

const QUICK_VOICE_PROMPTS: Record<
  GgVoiceLanguage,
  ReadonlyArray<{ label: string; query: string }>
> = {
  'en-IN': [
    { label: 'Red Saree', query: 'Red silk saree' },
    { label: 'Kurti under ₹599', query: 'Kurti under 599' },
    { label: 'Today Offers', query: 'Show discount offers' },
    { label: "Men's Shirts", query: "Men's shirts" },
  ],
  'hi-IN': [
    { label: 'लाल साड़ी', query: 'लाल साड़ी दिखाओ' },
    { label: '599 के अंदर कुर्ती', query: 'कुर्ती 599 के अंदर' },
    { label: 'आज के ऑफ़र', query: 'डिस्काउंट ऑफ़र दिखाओ' },
    { label: 'डिलीवरी नियम', query: 'डिलीवरी चार्ज कितना है' },
  ],
  'bn-IN': [
    { label: 'লাল শাড়ি', query: 'লাল শাড়ি দেখাও' },
    { label: '৫৯৯ এর মধ্যে কুর্তি', query: 'কুর্তি ৫৯৯ এর মধ্যে' },
    { label: 'আজকের অফার', query: 'ডিসকাউন্ট অফার দেখাও' },
    { label: 'ডেলিভারি তথ্য', query: 'ডেলিভারি চার্জ কত' },
  ],
};

export function GgAiAssistantModal<T extends GgVoiceProductItem>({
  open,
  onClose,
  catalogItems,
  currencySymbol,
  isBangladesh,
  bdtRate,
  onSelectProduct,
  onApplySearchFilters,
}: GgAiAssistantModalProps<T>) {
  const [language, setLanguage] = useState<GgVoiceLanguage>('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [micError, setMicError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<GgAssistantResult<T> | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const voiceMutedRef = useRef(voiceMuted);
  voiceMutedRef.current = voiceMuted;

  const speechSupported = Boolean(getSpeechRecognitionConstructor());
  const ttsSupported = supportsBrowserSpeechSynthesis();

  const stopRecognition = () => {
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
    setIsListening(false);
  };

  useEffect(() => {
    if (!open) {
      stopRecognition();
      cancelSpeechSynthesis();
      setIsSpeaking(false);
      setInterimTranscript('');
      setMicError('');
      return;
    }

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      stopRecognition();
      cancelSpeechSynthesis();
    };
  }, [open, onClose]);

  const handleToggleMute = () => {
    setVoiceMuted((prev) => {
      const next = !prev;
      if (next) {
        cancelSpeechSynthesis();
        setIsSpeaking(false);
      }
      return next;
    });
  };

  const runAssistantQuery = async (
    rawQuery: string,
    targetLang: GgVoiceLanguage = language
  ) => {
    const clean = rawQuery.trim();
    if (!clean) return;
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
      });
      setResult(evaluated);

      if (!voiceMutedRef.current && ttsSupported && evaluated.spokenReply) {
        speakAssistantReply(evaluated.spokenReply, targetLang, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
          onError: () => setIsSpeaking(false),
        });
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleStartListening = () => {
    setMicError('');
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        stopRecognition();
      }
      return;
    }

    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setMicError(
        'Voice microphone input is unavailable in this browser. Type your request below.'
      );
      inputRef.current?.focus();
      return;
    }

    cancelSpeechSynthesis();
    setIsSpeaking(false);
    stopRecognition();

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = language;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let capturedTranscript = '';
      let submitted = false;

      recognition.onstart = () => {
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
          stopRecognition();
          void runAssistantQuery(finalText.trim(), language);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        const code = String(event?.error || '').toLowerCase();
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setMicError(
            'Microphone permission was denied. Please allow mic access or type below.'
          );
        } else if (code === 'no-speech') {
          setMicError('No voice heard. Tap the microphone and speak clearly.');
        } else if (code === 'network') {
          setMicError(
            'Browser speech service needs internet access. You can still type below.'
          );
        } else if (code && code !== 'aborted') {
          setMicError('Could not capture voice right now. Please type below.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        if (capturedTranscript && !submitted) {
          submitted = true;
          void runAssistantQuery(capturedTranscript, language);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setMicError('Could not start voice microphone. Please type your query below.');
      inputRef.current?.focus();
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    stopRecognition();
    void runAssistantQuery(textInput.trim(), language);
  };

  const handleApplyToStorefront = () => {
    if (!result) return;
    cancelSpeechSynthesis();
    stopRecognition();
    onApplySearchFilters({
      action: result.action,
      searchQuery: result.appliedSearchQuery,
      category: result.detectedCategory,
      gender: result.detectedGender,
      priceRange: result.detectedPriceRange,
    });
    onClose();
  };

  if (!open) return null;

  const quickPrompts = QUICK_VOICE_PROMPTS[language];

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gg-ai-assistant-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#EFE2F5] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[#EFE2F5] bg-[#FDF9FC]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7E22CE] to-[#DB2777] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="gg-ai-assistant-title"
                className="text-sm sm:text-base font-bold text-[#1F122B] truncate"
              >
                GG AI Voice Assistant
              </h2>
              <p className="text-[11px] text-[#6B5B7B] truncate">
                Speak or type in English, Hindi, or Bengali
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {ttsSupported && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={voiceMuted ? 'Unmute GG AI voice' : 'Mute GG AI voice'}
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
                <span>{voiceMuted ? 'Muted' : isSpeaking ? 'Speaking' : 'Voice On'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close GG AI Assistant"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E6D9EE] bg-white text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Language selector */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F6EFFA] border border-[#EFE2F5]">
            {(
              [
                { code: 'en-IN', label: 'English' },
                { code: 'hi-IN', label: 'हिन्दी' },
                { code: 'bn-IN', label: 'বাংলা' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  stopRecognition();
                  setLanguage(opt.code);
                }}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  language === opt.code
                    ? 'bg-white text-[#7E22CE] shadow-xs'
                    : 'text-[#5B4B6B] hover:text-[#1F122B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Interactive Microphone Control */}
          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDFBFE] p-4 flex flex-col items-center text-center gap-2.5">
            <button
              type="button"
              onClick={handleStartListening}
              aria-label={isListening ? 'Stop listening' : 'Tap to speak to GG AI'}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                isListening
                  ? 'bg-[#DB2777] text-white scale-105 shadow-lg ring-4 ring-[#FBCFE8]'
                  : speechSupported
                  ? 'bg-gradient-to-br from-[#7E22CE] to-[#DB2777] text-white shadow-md hover:scale-105'
                  : 'bg-[#F3E8FF] text-[#7E22CE]'
              }`}
            >
              {isListening ? (
                <MicOff className="w-6 h-6" />
              ) : (
                <Mic className="w-6 h-6" />
              )}
            </button>

            <div className="space-y-0.5 max-w-sm">
              <div className="text-xs sm:text-sm font-bold text-[#1F122B]">
                {isListening
                  ? 'Listening... Tap to stop'
                  : isProcessing
                  ? 'Searching catalog...'
                  : speechSupported
                  ? 'Tap mic & ask for any product'
                  : 'Type your shopping question below'}
              </div>
              {interimTranscript && (
                <p className="text-xs font-medium text-[#7E22CE]">
                  &ldquo;{interimTranscript}&rdquo;
                </p>
              )}
              {!speechSupported && !micError && (
                <p className="text-[11px] text-[#6B5B7B]">
                  Voice input is unavailable in this browser; text search with spoken replies works below.
                </p>
              )}
              {micError && (
                <p className="text-[11px] font-medium text-[#B45309]">{micError}</p>
              )}
            </div>
          </div>

          {/* Fallback / Direct Text Input */}
          <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ask e.g. Red silk saree under ₹1500..."
              aria-label="Ask GG AI by typing"
              className="flex-1 min-w-0 rounded-xl border border-[#E6D9EE] bg-white px-3 py-2.5 text-xs sm:text-sm text-[#1F122B] placeholder:text-[#8E7C9E] focus:border-[#9333EA] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || isProcessing}
              aria-label="Send message to GG AI"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7E22CE] to-[#DB2777] px-4 min-h-[42px] text-xs font-bold text-white disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask</span>
            </button>
          </form>

          {/* One-tap quick sample prompts */}
          <div className="flex flex-wrap items-center gap-1.5">
            {quickPrompts.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => {
                  setTextInput(qp.query);
                  void runAssistantQuery(qp.query, language);
                }}
                className="rounded-lg border border-[#E6D9EE] bg-[#FAF5FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer whitespace-nowrap"
              >
                {qp.label}
              </button>
            ))}
          </div>

          {/* GG AI Response & Live Storefront Matches */}
          {result && (
            <div className="space-y-3 pt-1 border-t border-[#F4ECF8]">
              <div className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#7E22CE]">
                  <span>GG AI Reply</span>
                  {ttsSupported && !voiceMuted && result.spokenReply && (
                    <button
                      type="button"
                      onClick={() =>
                        speakAssistantReply(result.spokenReply, language, {
                          onStart: () => setIsSpeaking(true),
                          onEnd: () => setIsSpeaking(false),
                          onError: () => setIsSpeaking(false),
                        })
                      }
                      className="inline-flex items-center gap-1 text-[#DB2777] hover:underline cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Speak again</span>
                    </button>
                  )}
                </div>
                <p className="text-xs sm:text-sm font-medium text-[#1F122B] leading-relaxed">
                  {result.displayReply}
                </p>

                {(result.action === 'search' ||
                  result.action === 'offers' ||
                  result.action === 'reset' ||
                  result.action === 'cart' ||
                  result.action === 'orders') && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplyToStorefront}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>
                        {result.action === 'offers'
                          ? 'View All Offers'
                          : result.action === 'reset'
                          ? 'Browse Full Store'
                          : result.action === 'cart'
                          ? 'Open Cart'
                          : result.action === 'orders'
                          ? 'Open My Orders'
                          : `Apply to Storefront${
                              result.totalMatchCount > 0
                                ? ` (${result.totalMatchCount})`
                                : ''
                            }`}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {result.matchedProducts.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#1F122B]">
                    Matching Products ({result.totalMatchCount})
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {result.matchedProducts.map((item) => {
                      const imgUrl =
                        item.imageDataUrls[0] || item.imageDataUrl || '';
                      return (
                        <button
                          key={`gg-ai-${item.id}`}
                          type="button"
                          onClick={() => {
                            cancelSpeechSynthesis();
                            stopRecognition();
                            onSelectProduct(item);
                            onClose();
                          }}
                          className="rounded-xl border border-[#EFE2F5] bg-white hover:border-[#9333EA] overflow-hidden text-left transition-colors cursor-pointer flex flex-col"
                        >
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
                            <div className="text-[10px] font-semibold text-[#7E22CE] truncate">
                              {item.category}
                            </div>
                            <div className="text-xs font-bold text-[#1F122B] line-clamp-1">
                              {item.name}
                            </div>
                            <div className="text-xs font-mono-num font-bold text-[#1F122B]">
                              {isBangladesh
                                ? formatBdt(convertInrToBdt(item.price, bdtRate))
                                : formatCurrency(item.price, currencySymbol)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
