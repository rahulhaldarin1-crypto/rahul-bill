import { resolveApiUrl } from './appMode';
import {
  ALL_PRESET_PRODUCT_CATEGORIES,
  formatCurrency,
  inferProductAudience,
} from './calculations';
import { convertInrToBdt, formatBdt } from './region';
import { scoreProductSearchMatch, SmartDiscoverableItem } from './smartDiscovery';
import {
  analyzeUserTone,
  applyLearnedAndRegionalSynonyms,
  GgConversationMemory,
  GgUserTone,
  readGgAiLearningProfile,
  recordGgAiLearnedInteraction,
} from './ggAiLearningEngine';

export type { GgConversationMemory, GgUserTone };

export type GgVoiceLanguage =
  | 'en-IN'
  | 'bn-IN'
  | 'hi-IN'
  | 'as-IN'
  | 'brx-IN'
  | 'doi-IN'
  | 'gu-IN'
  | 'kn-IN'
  | 'ks-IN'
  | 'kok-IN'
  | 'mai-IN'
  | 'ml-IN'
  | 'mni-IN'
  | 'mr-IN'
  | 'ne-NP'
  | 'or-IN'
  | 'pa-IN'
  | 'sa-IN'
  | 'sat-IN'
  | 'sd-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'ur-IN';

export interface GgLanguageOption {
  code: GgVoiceLanguage;
  label: string;
  englishName: string;
  asrLocale: string;
  ttsFallbackLocales: string[];
  welcomeGreeting: string;
}

export const GG_LANGUAGE_PROMPT_HI =
  'कृपया अपनी पसंदीदा भाषा चुनें (GG AI उसी भाषा में बात करेगा):';

export const GG_AI_LANGUAGE_OPTIONS: ReadonlyArray<GgLanguageOption> = [
  {
    code: 'en-IN',
    label: 'English',
    englishName: 'English',
    asrLocale: 'en-IN',
    ttsFallbackLocales: ['en-IN', 'en-GB', 'en-US', 'en'],
    welcomeGreeting:
      "Welcome to Glamour Galleria! Tell me what vibe you're in the mood for today — ethnic elegance, trendy tops, or a surprise bargain?",
  },
  {
    code: 'bn-IN',
    label: 'বাংলা',
    englishName: 'Bengali',
    asrLocale: 'bn-IN',
    ttsFallbackLocales: ['bn-IN', 'bn-BD', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'নমস্কার! Glamour Galleria-তে আপনাকে স্বাগতম। আজকে কী দেখার মুড হচ্ছে বলুন তো — দারুণ শাড়ি, কুর্তি না কি মন ভালো করা কোনো সারপ্রাইজ ডিল?',
  },
  {
    code: 'hi-IN',
    label: 'हिन्दी',
    englishName: 'Hindi',
    asrLocale: 'hi-IN',
    ttsFallbackLocales: ['hi-IN', 'en-IN'],
    welcomeGreeting:
      'नमस्ते! Glamour Galleria में आपका स्वागत है। बताइए आज शॉपिंग का क्या मूड है — कुछ एथनिक, वेस्टर्न या कोई बढ़िया डील?',
  },
  {
    code: 'as-IN',
    label: 'অসমীয়া',
    englishName: 'Assamese',
    asrLocale: 'as-IN',
    ttsFallbackLocales: ['as-IN', 'bn-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'নমস্কাৰ! Glamour Galleria-লৈ আপোনাক স্বাগতম। আজি কি ধৰণৰ সুন্দৰ কালেকশন চাব বিচাৰিছে কওকচোন?',
  },
  {
    code: 'brx-IN',
    label: 'बड़ो',
    englishName: 'Bodo',
    asrLocale: 'hi-IN',
    ttsFallbackLocales: ['brx-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'खुलुमबाय! Glamour Galleria आव नोंथांखौ बरायबाय। आं दिनै नोंथांखौ माबोरै हेफाजाब होनो हागौ?',
  },
  {
    code: 'doi-IN',
    label: 'डोगरी',
    englishName: 'Dogri',
    asrLocale: 'hi-IN',
    ttsFallbackLocales: ['doi-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'नमस्ते! Glamour Galleria च तुंदा सुआगत ऐ। दस्सो अज्ज मैं तुंदी केह् मदद करी सकदा आं?',
  },
  {
    code: 'gu-IN',
    label: 'ગુજરાતી',
    englishName: 'Gujarati',
    asrLocale: 'gu-IN',
    ttsFallbackLocales: ['gu-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'નમસ્તે! Glamour Galleria માં આપનું સ્વાગત છે. બોલો આજે કયો મસ્ત કલેક્શન જોવાનો મૂડ છે?',
  },
  {
    code: 'kn-IN',
    label: 'ಕನ್ನಡ',
    englishName: 'Kannada',
    asrLocale: 'kn-IN',
    ttsFallbackLocales: ['kn-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'ನಮಸ್ಕಾರ! Glamour Galleria ಗೆ ನಿಮಗೆ ಸ್ವಾಗತ. ಇಂದು ನಿಮಗೆ ಯಾವ ಸ್ಟೈಲ್ ತೋರಿಸಲಿ ಹೇಳಿ?',
  },
  {
    code: 'ks-IN',
    label: 'کٲشُر / कॉशुर',
    englishName: 'Kashmiri',
    asrLocale: 'ur-IN',
    ttsFallbackLocales: ['ks-IN', 'ur-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'آداب! Glamour Galleria منز چھُ توہہِ خوش آمدید۔ ونو أز کِتھ کَنہِ کرٕ بہِ تُہنز مدد؟',
  },
  {
    code: 'kok-IN',
    label: 'कोंकणी',
    englishName: 'Konkani',
    asrLocale: 'mr-IN',
    ttsFallbackLocales: ['kok-IN', 'mr-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'नमस्कार! Glamour Galleria-त तुमकां येवकार। सांगात आयज तुमकां कितें दाखोवचें?',
  },
  {
    code: 'mai-IN',
    label: 'मैथिली',
    englishName: 'Maithili',
    asrLocale: 'hi-IN',
    ttsFallbackLocales: ['mai-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'प्रणाम! Glamour Galleria मे अहाँक स्वागत अछि। कहू आजु अहाँक पसंद के कोन कलेक्शन देखबाक अछि?',
  },
  {
    code: 'ml-IN',
    label: 'മലയാളം',
    englishName: 'Malayalam',
    asrLocale: 'ml-IN',
    ttsFallbackLocales: ['ml-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'നമസ്കാരം! Glamour Galleria-യിലേക്ക് സ്വാഗതം. ഇന്ന് നിങ്ങൾക്ക് ഏത് സ്റ്റൈൽ കാണാനാണ് ഇഷ്ടം?',
  },
  {
    code: 'mni-IN',
    label: 'ꯃꯩꯇꯩꯂꯣꯟ / মৈতৈলোন্',
    englishName: 'Manipuri (Meitei)',
    asrLocale: 'bn-IN',
    ttsFallbackLocales: ['mni-IN', 'bn-IN', 'as-IN', 'en-IN'],
    welcomeGreeting:
      'ꯈꯨꯔꯨꯝꯖꯔꯤ! Glamour Galleria ꯗꯥ ꯇꯔꯥꯝꯅꯥ ꯑꯣꯛꯆꯔꯤ। ꯉꯁꯤ ꯑꯩꯅꯥ ꯅꯈꯣꯏꯗꯥ ꯀꯔꯝꯅꯥ ꯃꯇꯦꯡ ꯄꯥꯡꯕꯥ ꯌꯥꯒꯅꯤ?',
  },
  {
    code: 'mr-IN',
    label: 'मराठी',
    englishName: 'Marathi',
    asrLocale: 'mr-IN',
    ttsFallbackLocales: ['mr-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'नमस्कार! Glamour Galleria मध्ये तुमचे स्वागत आहे. सांगा आज कोणता मस्त कलेक्शन पाहायचा आहे?',
  },
  {
    code: 'ne-NP',
    label: 'नेपाली',
    englishName: 'Nepali',
    asrLocale: 'ne-NP',
    ttsFallbackLocales: ['ne-NP', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'नमस्ते! Glamour Galleria मा तपाईंलाई स्वागत छ। भन्नुहोस् आज के हेर्न मन छ?',
  },
  {
    code: 'or-IN',
    label: 'ଓଡ଼ିଆ',
    englishName: 'Odia',
    asrLocale: 'or-IN',
    ttsFallbackLocales: ['or-IN', 'hi-IN', 'bn-IN', 'en-IN'],
    welcomeGreeting:
      'ନମସ୍କାର! Glamour Galleria କୁ ଆପଣଙ୍କୁ ସ୍ୱାଗତ। କୁହନ୍ତୁ ଆଜି କେଉଁ ସୁନ୍ଦର କଲେକ୍ସନ ଦେଖିବେ?',
  },
  {
    code: 'pa-IN',
    label: 'ਪੰਜਾਬੀ',
    englishName: 'Punjabi',
    asrLocale: 'pa-IN',
    ttsFallbackLocales: ['pa-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! Glamour Galleria ਵਿੱਚ ਤੁਹਾਡਾ ਸੁਆਗਤ ਹੈ। ਦੱਸੋ ਅੱਜ ਕਿਹੜਾ ਸ਼ਾਨਦਾਰ ਸਟਾਈਲ ਦੇਖਣਾ ਹੈ?',
  },
  {
    code: 'sa-IN',
    label: 'संस्कृतम्',
    englishName: 'Sanskrit',
    asrLocale: 'sa-IN',
    ttsFallbackLocales: ['sa-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'नमस्ते! Glamour Galleria मध्ये भवतः स्वागतम्। वदतु अद्य किं दर्शयामि?',
  },
  {
    code: 'sat-IN',
    label: 'ᱥᱟᱱᱛᱟᱲᱤ',
    englishName: 'Santali',
    asrLocale: 'bn-IN',
    ttsFallbackLocales: ['sat-IN', 'bn-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'ᱡᱚᱦᱟᱨ! Glamour Galleria ᱨᱮ ᱥᱟᱹᱜᱩᱱ ᱫᱟᱨᱟᱢ। ᱞᱟᱹᱭ ᱢᱮ ᱛᱮᱦᱮᱧ ᱤᱧ ᱪᱮᱫ ᱞᱮᱠᱟ ᱜᱚᱲᱚ ᱫᱟᱲᱮᱭᱟᱢᱟ?',
  },
  {
    code: 'sd-IN',
    label: 'سنڌي / सिन्धी',
    englishName: 'Sindhi',
    asrLocale: 'ur-IN',
    ttsFallbackLocales: ['sd-IN', 'ur-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'آداب! Glamour Galleria ۾ اوهان جو استقبال آهي۔ ٻڌايو اڄ مان اوهان جي ڪهڙي مدد ڪري سگهان ٿو؟',
  },
  {
    code: 'ta-IN',
    label: 'தமிழ்',
    englishName: 'Tamil',
    asrLocale: 'ta-IN',
    ttsFallbackLocales: ['ta-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'வணக்கம்! Glamour Galleria-விற்கு உங்களை அன்புடன் வரவேற்கிறோம். இன்று எந்த ஸ்டைல் பார்க்க ஆசைப்படுகிறீர்கள்?',
  },
  {
    code: 'te-IN',
    label: 'తెలుగు',
    englishName: 'Telugu',
    asrLocale: 'te-IN',
    ttsFallbackLocales: ['te-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'నమస్కారం! Glamour Galleria కు స్వాగతం. ఈరోజు ఏ కొత్త స్టైల్ చూద్దాం చెప్పండి?',
  },
  {
    code: 'ur-IN',
    label: 'اردو',
    englishName: 'Urdu',
    asrLocale: 'ur-IN',
    ttsFallbackLocales: ['ur-IN', 'hi-IN', 'en-IN'],
    welcomeGreeting:
      'السلام علیکم! Glamour Galleria میں خوش آمدید۔ بتائیے آج آپ کس خاص اسٹائل کے موڈ میں ہیں؟',
  },
];

const LANGUAGE_MAP = new Map<string, GgLanguageOption>(
  GG_AI_LANGUAGE_OPTIONS.map((opt) => [opt.code, opt])
);

export function isSupportedGgLanguage(code: unknown): code is GgVoiceLanguage {
  return typeof code === 'string' && LANGUAGE_MAP.has(code.trim());
}

export function getGgLanguageOption(lang: GgVoiceLanguage | string): GgLanguageOption {
  return LANGUAGE_MAP.get(String(lang || '').trim()) || GG_AI_LANGUAGE_OPTIONS[0];
}

export type GgPriceRangeFilter =
  | 'ALL'
  | 'under_299'
  | '300_599'
  | '600_999'
  | '1000_plus';

export type GgGenderFilter = 'ALL' | 'women' | 'men' | 'unisex';

export interface GgVoiceProductItem extends SmartDiscoverableItem {
  audience?: 'Women' | 'Men' | 'Both / Unisex';
  imageDataUrl?: string;
  imageDataUrls: string[];
}

export interface GgScreenContextProduct {
  id: string;
  name: string;
  category: string;
  subCategory?: string;
  price: number;
  originalPrice?: number;
  color?: string;
  size?: string;
  stockQty?: number;
  snippet?: string;
}

export interface GgScreenContext {
  portalView?: string;
  sectionTab?: string;
  accountTab?: string;
  activeCategory?: string;
  activeSubCategory?: string;
  activeGender?: string;
  activePriceRange?: string;
  searchQuery?: string;
  viewingProduct?: GgScreenContextProduct | null;
  visibleProducts?: GgScreenContextProduct[];
}

export type GgAssistantActionType =
  | 'chat'
  | 'search'
  | 'alternatives'
  | 'offers'
  | 'reset'
  | 'cart'
  | 'orders'
  | 'faq';

export interface GgRecommendedProduct<T extends GgVoiceProductItem = GgVoiceProductItem> {
  item: T;
  persuasiveReason: string;
}

export interface GgAssistantResult<T extends GgVoiceProductItem = GgVoiceProductItem> {
  action: GgAssistantActionType;
  replyLanguage: GgVoiceLanguage;
  userQuery: string;
  appliedSearchQuery: string;
  matchedProducts: T[];
  recommendedReasons: Record<string, string>;
  totalMatchCount: number;
  isAlternativeRecommendation: boolean;
  outOfStockItemName?: string;
  detectedCategory?: string;
  detectedGender?: GgGenderFilter;
  detectedPriceRange?: GgPriceRangeFilter;
  detectedSize?: string;
  detectedColor?: string;
  detectedTone?: GgUserTone;
  maxPrice?: number;
  updatedMemory?: GgConversationMemory;
  isError?: boolean;
  errorCode?: string;
  spokenReply: string;
  displayReply: string;
}

export type GgExternalAiResponder = (context: {
  query: string;
  language: GgVoiceLanguage;
  catalogCount: number;
}) => Promise<{ reply: string; searchTerms?: string } | null>;

// Minimal SpeechRecognition browser type definitions (zero external deps)
export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      length: number;
      [altIndex: number]: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

export interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function getSpeechRecognitionConstructor():
  | (new () => BrowserSpeechRecognition)
  | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function supportsBrowserSpeechSynthesis(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export const WEBSITE_WELCOME_BENGALI =
  'নমস্কার, Glamour Galleria-তে আপনাকে স্বাগতম! বলুন কীভাবে সাহায্য করতে পারি?';

let speechSequenceId = 0;

export function cancelSpeechSynthesis(): void {
  speechSequenceId += 1;
  if (!supportsBrowserSpeechSynthesis()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore speech synthesis cancellation errors
  }
}

export function getSpeechRecognitionLocale(lang: GgVoiceLanguage): string {
  return getGgLanguageOption(lang).asrLocale || lang;
}

export function formatSpokenTextFromDisplay(text: string): string {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/^[ \t]*#{1,6}[ \t]*/gm, '')
    .replace(/^[ \t]*[•*-][ \t]+/gm, '')
    .replace(/[`]+/g, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function speakAssistantReply(
  text: string,
  lang: GgVoiceLanguage,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): void {
  const cleanText = formatSpokenTextFromDisplay(text);
  if (!cleanText || !supportsBrowserSpeechSynthesis()) {
    options?.onEnd?.();
    return;
  }

  const currentSeq = ++speechSequenceId;
  const langConfig = getGgLanguageOption(lang);
  const candidateLocales = langConfig.ttsFallbackLocales.length > 0
    ? langConfig.ttsFallbackLocales
    : [lang, 'hi-IN', 'en-IN'];

  const dispatchSpeak = () => {
    if (currentSeq !== speechSequenceId) return;
    try {
      const synth = window.speechSynthesis;
      synth.resume?.();

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = lang;
      utterance.rate = 1;
      utterance.pitch = 1;

      const voices = synth.getVoices();
      if (Array.isArray(voices) && voices.length > 0) {
        let chosenVoice: SpeechSynthesisVoice | undefined;
        for (const loc of candidateLocales) {
          const locLower = loc.toLowerCase();
          const locPrefix = locLower.split('-')[0];
          chosenVoice =
            voices.find((v) => v.lang.toLowerCase() === locLower) ||
            voices.find((v) => v.lang.toLowerCase().startsWith(`${locPrefix}-`)) ||
            voices.find((v) => v.lang.toLowerCase() === locPrefix);
          if (chosenVoice) break;
        }
        if (chosenVoice) {
          utterance.voice = chosenVoice;
          utterance.lang = chosenVoice.lang;
        }
      }

      utterance.onstart = () => {
        if (currentSeq === speechSequenceId) options?.onStart?.();
      };
      utterance.onend = () => {
        if (currentSeq === speechSequenceId) options?.onEnd?.();
      };
      utterance.onerror = () => {
        if (currentSeq === speechSequenceId) options?.onError?.();
      };

      synth.speak(utterance);
    } catch {
      options?.onError?.();
    }
  };

  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
      setTimeout(dispatchSpeak, 30);
    } else {
      dispatchSpeak();
    }
  } catch {
    options?.onError?.();
  }
}

export function getWelcomeMessage(lang: GgVoiceLanguage): string {
  return getGgLanguageOption(lang).welcomeGreeting;
}

// Hindi & Bengali (native script + Romanized) to English catalog keyword mapping
const MULTILINGUAL_TERM_MAP: Array<[RegExp, string]> = [
  // Colors
  [/লাল|लाल|\blal\b/gi, 'red'],
  [/গোলাপি|গোলাপী|गुलाबी|\bgulabi\b/gi, 'pink'],
  [/কালো|काला|काली|\bkala\b|\bkalo\b/gi, 'black'],
  [/সাদা|सफ़ेद|सफेद|\bsafed\b|\bshada\b|\bsada\b/gi, 'white'],
  [/নীল|नीला|नीली|\bneel\b|\bneela\b|\bnil\b/gi, 'blue'],
  [/সবুজ|हरा|हरी|\bhara\b|\bsobuj\b|\bsabuj\b/gi, 'green'],
  [/হলুদ|पीला|पीली|\bpeela\b|\bpila\b|\bholud\b/gi, 'yellow'],
  [/সোনালী|সোনালি|सुनहरा|सोना|\bsonali\b|\bsunehra\b/gi, 'gold'],
  [/মেরুন|मैरून/gi, 'maroon'],
  [/বেগুনি|बैंगनी/gi, 'purple'],

  // Product Categories & Items
  [/শাড়ি|শাড়ি|साड़ी|साडी|\bsadi\b/gi, 'saree'],
  [/কুর্তি|কুর্তা|कुर्ती|कुर्ता/gi, 'kurti'],
  [/লেহেঙ্গা|लहंगा/gi, 'lehenga'],
  [/ব্লাউজ|ब्लाउज/gi, 'blouse'],
  [/সেলোয়ার|सलवार/gi, 'salwar kameez'],
  [/জুতো|জুতা|जूता|जूते|सैंडल|\bjuta\b|\bjuto\b/gi, 'shoes'],
  [/স্নিকার্স|स्नीकर्स/gi, 'sneakers'],
  [/হিল|हील्स/gi, 'heels'],
  [/গয়না|গহনা|गहने|आभूषण|\bgahne\b|\bgoyna\b/gi, 'jewellery'],
  [/ঝুমকা|झुमका/gi, 'jhumka earrings'],
  [/নেকলেস|हार|\bhaar\b/gi, 'necklace'],
  [/চুড়ি|চুরি|चूड़ी|चूड़ियाँ/gi, 'bangles'],
  [/লিপস্টিক|लिपस्टिक/gi, 'lipstick'],
  [/কাজল|काजल/gi, 'kajal'],
  [/মেকআপ|मेकअप/gi, 'cosmetics'],
  [/পারফিউম|सुगंध|इत्र|\bitr\b/gi, 'perfume'],
  [/জ্যাকেট|जैकेट/gi, 'jacket'],
  [/সোয়েটার|स्वेटर/gi, 'sweater'],
  [/শীতের|শীতকালীন|सर्दियों|सर्दी/gi, 'winter'],
  [/হ্যান্ডব্যাগ|পার্স|ব্যাগ|बैग|पर्स/gi, 'handbag'],
  [/শার্ট|शर्ट/gi, 'shirts'],
  [/টি-শার্ট|টি শার্ট|टी-शर्ट/gi, 't-shirts'],
  [/জিন্স|जींस/gi, 'jeans'],
  [/প্যান্ট|पैंट/gi, 'trouser'],
  [/ঘড়ি|घड़ी|\bghadi\b|\bghori\b/gi, 'watch'],
  [/চশমা|সানগ্লাস|चश्मा/gi, 'sunglasses'],
  [/সিল্ক|रेशमी|रेशम/gi, 'silk'],
  [/কটন|সুতি|सूती|कॉटन/gi, 'cotton'],
  [/বেনারসি|बनारसी/gi, 'banarasi'],

  // Audience
  [/ছেলেদের|পুরুষদের|लड़कों|पुरुषों|मर्दों|\bmens\b|\bmen's\b|\bgents\b/gi, 'men'],
  [/মেয়েদের|মহিলাদের|নারীদের|लड़कियों|महिलाओं|\bwomens\b|\bwomen's\b|\bladies\b/gi, 'women'],
];

const STOP_FILLER_WORDS = new Set([
  'show', 'me', 'find', 'search', 'for', 'please', 'i', 'want', 'need', 'looking',
  'buy', 'get', 'can', 'you', 'some', 'best', 'good', 'nice', 'in', 'with', 'the',
  'a', 'an', 'of', 'on', 'to', 'and', 'or', 'price', 'rupees', 'rs', 'inr', 'bdt',
  'taka', 'under', 'below', 'less', 'than', 'within', 'above', 'over', 'from', 'do',
  'have', 'any', 'is', 'there', 'available', 'stock', 'size', 'color', 'colour',
  'among', 'these', 'those', 'which', 'one', 'ones', 'more', 'other', 'else', 'cheaper',
  'lowest', 'lower', 'budget', 'affordable', 'tell', 'about', 'what', 'are',
  'dikhao', 'dikhaiye', 'chahiye', 'batao', 'karo', 'ke', 'andar', 'tak', 'wala',
  'wali', 'ka', 'ki', 'ko', 'dekhau', 'dekhao', 'chai', 'dao', 'er', 'modhye',
  'niche', 'daam', 'ache', 'achhe', 'kono', 'hai', 'kya', 'mil', 'milega',
  'egulor', 'ogulor', 'etar', 'konta', 'kongulo', 'sosta', 'kom', 'aro',
  'টাকা', 'টাকার', 'মধ্যে', 'নিচে', 'উপরে', 'দেখাও', 'দিন', 'চাই', 'খুঁজে', 'আছে', 'কোনো',
  'এগুলোর', 'ওগুলোর', 'এর', 'কোনটা', 'কোনগুলো', 'একটু', 'কম', 'দামে', 'সস্তা', 'আরো', 'ভালো',
  'दिखाओ', 'दिखाइए', 'चाहिए', 'बताओ', 'के', 'अंदर', 'तक', 'नीचे', 'रुपये', 'वाला', 'वाली', 'है', 'क्या',
  'इनमें', 'उनमें', 'इसमें', 'कौन', 'सा', 'सी', 'से', 'सस्ता', 'और', 'कम',
]);

const RELATED_CATEGORY_GROUPS: Record<string, readonly string[]> = {
  Saree: ['Bridal & Ethnic Wear', 'Kurti', "Women's Clothing"],
  Kurti: ["Women's Clothing", 'Top', 'Bridal & Ethnic Wear'],
  "Women's Clothing": ['Kurti', 'Saree', 'Top', 'Bottom Wear', 'Bridal & Ethnic Wear'],
  'Bridal & Ethnic Wear': ['Saree', 'Kurti', "Women's Clothing", "Women's Jewellery"],
  Top: ["Women's Clothing", 'Kurti', 'T-Shirts', 'Shirts'],
  Shirts: ['T-Shirts', "Men's Ethnic / Kurta", 'Top', 'Jacket'],
  'T-Shirts': ['Shirts', 'Top', 'Winter Collection'],
  Shoes: ['Footwear', 'Winter Collection'],
  Footwear: ['Shoes'],
  "Women's Jewellery": ['Fashion Accessories', 'Bridal & Ethnic Wear', 'Watches & Accessories'],
  'Cosmetics & Beauty Products': ['Cosmetics', 'Skincare', 'Perfumes & Fragrances'],
  Cosmetics: ['Cosmetics & Beauty Products', 'Skincare'],
  Skincare: ['Cosmetics & Beauty Products', 'Hair Care & Styling'],
  'Perfumes & Fragrances': ["Men's Perfumes & Grooming", 'Cosmetics & Beauty Products'],
  Jacket: ['Winter Collection', 'Sweater'],
  Sweater: ['Winter Collection', 'Jacket'],
  'Winter Collection': ['Jacket', 'Sweater'],
  'Bags & Wallets': ['Bags & Backpacks', 'Fashion Accessories'],
  'Bags & Backpacks': ['Bags & Wallets', 'Fashion Accessories'],
};

function resolveEffectiveLanguage(
  _rawText: string,
  selectedLang: GgVoiceLanguage
): GgVoiceLanguage {
  // Strictly honor the customer's selected language throughout conversation, prompt, and TTS
  return getGgLanguageOption(selectedLang).code;
}

function normalizeBengaliHindiDigits(text: string): string {
  const bengaliDigits = '০১২৩৪৫৬৭৮৯';
  const hindiDigits = '०१२३४५६७८९';
  let out = '';
  for (const ch of text) {
    const bIdx = bengaliDigits.indexOf(ch);
    if (bIdx >= 0) {
      out += String(bIdx);
      continue;
    }
    const hIdx = hindiDigits.indexOf(ch);
    if (hIdx >= 0) {
      out += String(hIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

function isItemInStock(item: GgVoiceProductItem): boolean {
  return item.stockQty === undefined || item.stockQty > 0;
}

function extractSizeConstraint(text: string): string | undefined {
  const m = text.match(
    /\b(?:size\s*)?(XXS|XS|S|M|L|XL|XXL|FREE|6|7|8|9|10|11|12)\b/i
  );
  if (m) {
    const token = m[1].toUpperCase();
    // Avoid misreading standalone English word "s" unless preceded by "size"
    if ((token === 'S' || token === 'M' || token === 'L') && !/size/i.test(m[0])) {
      return undefined;
    }
    return token;
  }
  if (/\b(?:small size|size small)\b/i.test(text)) return 'S';
  if (/\b(?:medium size|size medium)\b/i.test(text)) return 'M';
  if (/\b(?:large size|size large)\b/i.test(text)) return 'L';
  return undefined;
}

function extractPriceConstraint(normalized: string): {
  priceRangeFilter?: GgPriceRangeFilter;
  maxPrice?: number;
  minPrice?: number;
} {
  const lower = normalizeBengaliHindiDigits(normalized).toLowerCase();
  const underMatch =
    lower.match(
      /(?:under|below|less than|within|max|upto|up to|ke andar|andar|tak|niche|নিচে|মধ্যে|कम|अंदर)\s*(?:rs\.?|₹|inr|bdt)?\s*(\d{2,6})/i
    ) ||
    lower.match(
      /(\d{2,6})\s*(?:rs\.?|₹|inr|bdt|taka|rupees|টাকা|টাকার|रुपये)?\s*(?:ke andar|andar|tak|niche|er modhye|নিচে|মধ্যে|के अंदर|से कम)/i
    );

  if (underMatch) {
    const maxVal = Number(underMatch[1]);
    if (Number.isFinite(maxVal) && maxVal > 0) {
      let range: GgPriceRangeFilter | undefined;
      if (maxVal <= 300) range = 'under_299';
      else if (maxVal <= 600) range = '300_599';
      else if (maxVal <= 1000) range = '600_999';
      return { maxPrice: maxVal, priceRangeFilter: range };
    }
  }

  const aboveMatch = lower.match(
    /(?:above|over|more than|minimum|min|উপরে|বেশি|ज्यादा|ऊपर)\s*(?:rs\.?|₹|inr|bdt)?\s*(\d{2,6})/i
  );
  if (aboveMatch) {
    const minVal = Number(aboveMatch[1]);
    if (Number.isFinite(minVal) && minVal > 0) {
      return {
        minPrice: minVal,
        priceRangeFilter: minVal >= 1000 ? '1000_plus' : undefined,
      };
    }
  }

  return {};
}

const COLOR_TERM_REGEX =
  /\b(red|pink|black|white|blue|green|yellow|gold|golden|maroon|purple|peach|orange|silver|navy|beige|brown|grey|gray|cream|emerald|crimson)\b/i;

function extractColorConstraint(text: string): string | undefined {
  const m = text.match(COLOR_TERM_REGEX);
  if (!m) return undefined;
  const c = m[1].toLowerCase();
  if (c === 'golden') return 'gold';
  if (c === 'gray') return 'grey';
  return c;
}

function detectCategoryFromTerms(text: string): string | undefined {
  const lower = text.toLowerCase();
  const sortedCats = [...ALL_PRESET_PRODUCT_CATEGORIES].sort(
    (a, b) => b.length - a.length
  );
  for (const cat of sortedCats) {
    if (lower.includes(cat.toLowerCase())) {
      return cat;
    }
  }
  const keywordCatMap: Array<[RegExp, string]> = [
    [/\b(saree|sarees|banarasi|tant|jamdani|kanjivaram|organza saree)\b/i, 'Saree'],
    [/\b(kurti|kurtis|anarkali|alia cut|naira cut|salwar)\b/i, 'Kurti'],
    [/\b(lehenga|bridal|dulhan|wedding ethnic)\b/i, 'Bridal & Ethnic Wear'],
    [/\b(jewellery|jewelry|jhumka|earring|earrings|necklace|bangle|bangles|payel|anklet)\b/i, "Women's Jewellery"],
    [/\b(lipstick|kajal|eyeliner|mascara|foundation|makeup|blush|cosmetic|cosmetics)\b/i, 'Cosmetics & Beauty Products'],
    [/\b(perfume|perfumes|fragrance|attar|mist|deodorant|scent)\b/i, 'Perfumes & Fragrances'],
    [/\b(handbag|sling bag|tote|wallet|clutch|purse)\b/i, 'Bags & Wallets'],
    [/\b(backpack|duffel)\b/i, 'Bags & Backpacks'],
    [/\b(heels|sandals|jutti|kolhapuri|shoes|sneakers|loafers|boots|footwear)\b/i, 'Shoes'],
    [/\b(jacket|jackets|bomber|puffer)\b/i, 'Jacket'],
    [/\b(sweater|sweaters|pullover|cardigan)\b/i, 'Sweater'],
    [/\b(hoodie|winter|shawl|muffler)\b/i, 'Winter Collection'],
    [/\b(t-shirt|tshirt|polo tee|tees)\b/i, 'T-Shirts'],
    [/\b(shirt|shirts|formal shirt|casual shirt)\b/i, 'Shirts'],
    [/\b(jeans|denim)\b/i, 'Jeans'],
    [/\b(skincare|face wash|serum|moisturizer|sunscreen|lip balm)\b/i, 'Skincare'],
    [/\b(shampoo|conditioner|hair oil|hair serum)\b/i, 'Hair Care & Styling'],
    [/\b(sunglass|sunglasses|eyewear|aviator)\b/i, 'Sunglasses & Eyewear'],
    [/\b(watch|watches)\b/i, 'Watches & Accessories'],
  ];
  for (const [pattern, cat] of keywordCatMap) {
    if (pattern.test(lower)) return cat;
  }
  return undefined;
}

const MULTI_LANG_LOCAL_PHRASES: Partial<
  Record<
    GgVoiceLanguage,
    {
      identity: string;
      found: (count: number, name: string, price: string) => string;
      alternatives: (altName: string, altPrice: string) => string;
      noStock: string;
      overview: (count: number, cats: string, minPrice: number) => string;
      howToBuy: string;
      delivery: string;
      photoTrust: string;
      account: string;
    }
  >
> = {
  'as-IN': {
    identity:
      'মোৰ নাম Glamour Galleria! মই কেৱল দোকানৰ সহায়ক নহয়, আপোনাৰ ষ্টাইল পাৰ্টনাৰো — আৰু আমাৰ সামগ্ৰী সঁচাকৈয়ে বহু ভালো, আপুনি নিঃসন্দেহে বিশ্বাস কৰিব পাৰিব। কওক আজি কি চাম?',
    found: (c, n, p) =>
      `আপোনাৰ বাবে ${c}টা বাছনি কৰা ইন-ষ্টক সামগ্ৰী আছে! বিশেষকৈ ${n} (${p}) গুণমানত বহু সুন্দৰ, ৮ দিনৰ সহজ এক্সচেঞ্জো আছে — পছন্দ হ’লনে?`,
    alternatives: (n, p) =>
      `সেই নিৰ্দিষ্ট ডিজাইনটো এতিয়া ষ্টকত নাই, পিছে মন বেয়া নকৰিব! একে ধৰণৰ ${n} (${p}) এতিয়া ষ্টকত আছে — চাই লওকচোন কেনেকুৱা লাগে!`,
    noStock:
      'সেই সামগ্ৰীটো বৰ্তমান ষ্টকত নাই। আপোনাৰ পছন্দৰ ৰং, শ্ৰেণী বা বাজেট জনালে মই আন সুন্দৰ বিকল্প দেখুৱাম — কি চাম কওক?',
    overview: (c, cats, min) =>
      `glamourgalleria.top-ত এতিয়া ${c}টা ইন-ষ্টক সামগ্ৰী উপলব্ধ আছে — যেনে ${cats} (মূল্য ₹${min || 99}-ৰ পৰা আৰম্ভ)। আমাৰ সামগ্ৰীৰ মান বহু ভালো; আপুনি কিহৰ বাবে বিচাৰিছে কওকচোন?`,
    howToBuy:
      'glamourgalleria.top-ত যিকোনো সামগ্ৰী বাছি লওক, ছাইজ ও মূল্য চাওক, তাৰ পিছত COD বা অনলাইন পেমেন্টেৰে অৰ্ডাৰ কৰক — কওক আজি কোনটো প্যাক কৰোঁ?',
    delivery:
      'সাধাৰণতে ৩-ৰ পৰা ৭ দিনৰ ভিতৰত ডেলিভাৰী হয় (অঞ্চল অনুযায়ী) আৰু My Orders-ত লাইভ চাব পাৰিব। আপুনি ক’লৈ অৰ্ডাৰ কৰিব?',
    photoTrust:
      'প্ৰকৃত সামগ্ৰী ফটোৰ দৰেই আহে, কেৱল স্ক্ৰীণ বা পোহৰৰ বাবে ৰঙৰ সামান্য পাৰ্থক্য হ’ব পাৰে। আমাৰ সামগ্ৰী সঁচাকৈয়ে ভালো, অসুবিধা হ’লে ৮ দিনৰ ফটো এক্সচেঞ্জো আছে — নিশ্চিন্তে চাব পাৰে!',
    account:
      'Google Sign-In বা ফোন নম্বৰ ও পাছৱৰ্ডেৰে একাউণ্ট খুলি GG PASS, Offers Mail আৰু My Orders ব্যৱহাৰ কৰিব পাৰিব। খোলোঁতে কিবা সহায় লাগে নেকি?',
  },
  'gu-IN': {
    identity:
      'મારું નામ Glamour Galleria છે! હું તમારો મજાનો શોપિંગ સાથી છું — અને અમારી પ્રોડક્ટ્સ ખરેખર ખૂબ સારી ક્વોલિટીની છે, તમે આંખ બંધ કરીને વિશ્વાસ કરી શકો છો! બોલો આજે શું જોવું છે?',
    found: (c, n, p) =>
      `તમારા માટે ${c} શાનદાર ઇન-સ્ટોક પ્રોડક્ટ્સ મળી છે! ખાસ કરીને ${n} (${p}) ક્વોલિટીમાં સુપર છે અને 8-દિવસના એક્સચેન્જ સાથે આવે છે — કયો પીસ બતાવું?`,
    alternatives: (n, p) =>
      `એ ચોક્કસ ડિઝાઇન હાલ પૂરી થઈ ગઈ છે, પણ ચિંતા ન કરો! એ જ સ્ટાઇલ અને બજેટમાં ${n} (${p}) અત્યારે સ્ટોકમાં છે — જુઓ તમને કેવો લાગ્યો!`,
    noStock:
      'આ ચોક્કસ પ્રોડક્ટ હાલ સ્ટોકમાં નથી. તમારો મનપસંદ રંગ, કેટેગરી અથવા બજેટ જણાવો — હું મસ્ત બીજો ઓપ્શન બતાવું?',
    overview: (c, cats, min) =>
      `glamourgalleria.top પર હાલ ${c} પ્રોડક્ટ્સ સ્ટોકમાં છે — જેમ કે ${cats} (કિંમત ₹${min || 99} થી શરૂ). અમારી ક્વોલિટી પર પૂરો ભરોસો રાખી શકો — આજે શું શોધી રહ્યા છો?`,
    howToBuy:
      'પ્રોડક્ટ પસંદ કરો, સાઈઝ અને ₹ કિંમત જુઓ, અને COD અથવા ઓનલાઇન પેમેન્ટથી ઓર્ડર પૂરો કરો — કહો આજે શું પેક કરીએ?',
    delivery:
      'સામાન્ય રીતે 3 થી 7 દિવસમાં ડિલિવરી થાય છે (વિસ્તાર મુજબ) અને My Orders માં લાઈવ ટ્રેક કરી શકાય. કયા શહેરમાં મંગાવવું છે?',
    photoTrust:
      'અસલી પ્રોડક્ટ ફોટા જેવો જ હોય છે, સ્ક્રીન કે લાઇટિંગથી રંગમાં થોડો તફાવત હોઈ શકે. અમારી પ્રોડક્ટ્સ ખૂબ સારી છે અને 8-દિવસની ફોટો-પ્રૂફ એક્સચેન્જ પણ છે — નિશ્ચિંત રહો!',
    account:
      'Google Sign-In અથવા ફોન નંબર અને પાસવર્ડથી એકાઉન્ટ બનાવી GG PASS, Offers Mail અને My Orders નો લાભ લો. કોઈ મદદ જોઈએ?',
  },
  'kn-IN': {
    identity:
      'ನನ್ನ ಹೆಸರು Glamour Galleria! ನಾನು ನಿಮ್ಮ ಖುಷಿಯ ಶಾಪಿಂಗ್ ಸಂಗಾತಿ — ನಮ್ಮ ಪ್ರಾಡಕ್ಟ್‌ಗಳ ಕ್ವಾಲಿಟಿ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ, ನೀವು ಖಂಡಿತ ನಂಬಬಹುದು! ಇಂದು ನಿಮಗೆ ಏನು ತೋರಿಸಲಿ ಹೇಳಿ?',
    found: (c, n, p) =>
      `ನಿಮಗಾಗಿ ${c} ಉತ್ಪನ್ನಗಳು ಸ್ಟಾಕ್‌ನಲ್ಲಿವೆ! ${n} (${p}) ಈಗ ಲಭ್ಯವಿದ್ದು 8-ದಿನಗಳ ಸುಲಭ ಎಕ್ಸ್‌ಚೇಂಜ್ ಸೌಲಭ್ಯವೂ ಇದೆ — ಯಾವುದು ಇಷ್ಟವಾಯಿತು?`,
    alternatives: (n, p) =>
      `ಆ ನಿರ್ದಿಷ್ಟ ವಿನ್ಯಾಸ ಈಗ ಸ್ಟಾಕ್‌ನಲ್ಲಿಲ್ಲ, ಆದರೆ ಅದೇ ರೀತಿಯ ${n} (${p}) ಲಭ್ಯವಿದೆ — ನೋಡಿ ನಿಮಗೆ ಇಷ್ಟವಾಗುತ್ತದೆಯೇ!`,
    noStock: 'ಆ ಉತ್ಪನ್ನ ಸದ್ಯ ಸ್ಟಾಕ್‌ನಲ್ಲಿಲ್ಲ. ನಿಮ್ಮ ಬಜೆಟ್, ಬಣ್ಣ ಅಥವಾ ವಿಭಾಗವನ್ನು ತಿಳಿಸಿ — ಬೇರೆ ಒಳ್ಳೆಯ ಆಯ್ಕೆ ತೋರಿಸಲೇ?',
    overview: (c, cats, min) =>
      `glamourgalleria.top ನಲ್ಲಿ ${c} ಉತ್ಪನ್ನಗಳು ಸ್ಟಾಕ್‌ನಲ್ಲಿವೆ — ${cats} (ಬೆಲೆ ₹${min || 99} ರಿಂದ). ನಮ್ಮ ಕ್ವಾಲಿಟಿ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ; ನಿಮಗೆ ಯಾವ ಸ್ಟೈಲ್ ಬೇಕು ಹೇಳಿ?`,
    howToBuy: 'ಉತ್ಪನ್ನವನ್ನು ಆಯ್ಕೆಮಾಡಿ, ಸೈಜ್ ಮತ್ತು ಬೆಲೆ ನೋಡಿ, COD ಅಥವಾ ಆನ್‌ಲೈನ್ ಪೇಮೆಂಟ್ ಮೂಲಕ ಆರ್ಡರ್ ಮಾಡಿ — ಯಾವುದಾದರೂ ಸಹಾಯ ಬೇಕೇ?',
    delivery: 'ಸಾಮಾನ್ಯವಾಗಿ 3 ರಿಂದ 7 ದಿನಗಳಲ್ಲಿ ಡೆಲಿವರಿ ಆಗುತ್ತದೆ. ನಿಮ್ಮ ಖಾತೆಯ My Orders ನಲ್ಲಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಬಹುದು!',
    photoTrust:
      'ಉತ್ಪನ್ನವು ಚಿತ್ರದಂತೆಯೇ ಇರುತ್ತದೆ; ಸ್ಕ್ರೀನ್ ಬೆಳಕಿನಿಂದ ಸ್ವಲ್ಪ ಬಣ್ಣ ವ್ಯತ್ಯಾಸವಿರಬಹುದು. ನಮ್ಮ ಪ್ರಾಡಕ್ಟ್‌ಗಳು ಉತ್ತಮ ಗುಣಮಟ್ಟದವು, ಜೊತೆಗೆ 8-ದಿನದ ಎಕ್ಸ್‌ಚೇಂಜ್ ಇದೆ!',
    account: 'Google Sign-In ಅಥವಾ ಫೋನ್/ಪಾಸ್‌ವರ್ಡ್ ಮೂಲಕ ಖಾತೆ ತೆರೆದು GG PASS, Offers Mail ಮತ್ತು My Orders ಬಳಸಿ.',
  },
  'ml-IN': {
    identity:
      'എന്റെ പേര് Glamour Galleria എന്നാണ്! ഞാൻ നിങ്ങളുടെ സന്തോഷമുള്ള ഷോപ്പിംഗ് കൂട്ടുകാരനാണ് — ഞങ്ങളുടെ പ്രൊഡക്റ്റുകളുടെ ക്വാളിറ്റി വളരെ മികച്ചതാണ്, നിങ്ങൾക്ക് വിശ്വസിക്കാം! ഇന്ന് എന്താണ് നോക്കുന്നത്?',
    found: (c, n, p) =>
      `നിങ്ങൾക്കായി ${c} ഉൽപ്പന്നങ്ങൾ സ്റ്റോക്കിലുണ്ട്! ${n} (${p}) ഇപ്പോൾ ലഭ്യമാണ്, 8 ദിവസത്തെ എക്സ്ചേഞ്ച് സൗകര്യവുമുണ്ട് — ഏതാണ് ഇഷ്ടമായത്?`,
    alternatives: (n, p) =>
      `ആ ഡിസൈൻ ഇപ്പോൾ സ്റ്റോക്കിൽ ഇല്ല, പക്ഷേ അതേ സ്റ്റൈലിലുള്ള ${n} (${p}) ഇപ്പോൾ ലഭ്യമാണ് — ഒന്ന് നോക്കൂ ഇഷ്ടപ്പെട്ടോ എന്ന് പറയൂ!`,
    noStock: 'ആ ഉൽപ്പന്നം ഇപ്പോൾ സ്റ്റോക്കിൽ ഇല്ല. നിങ്ങളുടെ ബജറ്റോ നിറമോ കാറ്റഗറിയോ പറയൂ — വേറെ നല്ലത് കാണിക്കട്ടെ?',
    overview: (c, cats, min) =>
      `glamourgalleria.top-ൽ ${c} ഉൽപ്പന്നങ്ങൾ സ്റ്റോക്കിലുണ്ട് — ${cats} (വില ₹${min || 99} മുതൽ). നിങ്ങളുടെ ബജറ്റോ സ്റ്റൈലോ പങ്കുവയ്ക്കൂ!`,
    howToBuy: 'ഉൽപ്പന്നം തിരഞ്ഞെടുത്ത് സൈസും വിലയും പരിശോധിക്കുക, തുടർന്ന് COD അല്ലെങ്കിൽ ഓൺലൈൻ പേയ്‌മെന്റ് വഴി ഓർഡർ ചെയ്യുക.',
    delivery: 'സാധാരണയായി 3 മുതൽ 7 ദിവസത്തിനുള്ളിൽ ഡെലിവറി ലഭിക്കും. My Orders വഴി ലൈവ് സ്റ്റാറ്റസ് ട്രാക്ക് ചെയ്യാം.',
    photoTrust:
      'ഫോട്ടോയിലുള്ളതുപോലെ തന്നെയാണ് ഉൽപ്പന്നം; സ്ക്രീൻ ലൈറ്റ് കാരണം ചെറിയ നിറവ്യത്യാസം ഉണ്ടായേക്കാം. ഗുണമേന്മ ഉറപ്പാണ്, കൂടാതെ 8 ദിവസത്തെ ഫോട്ടോ എക്സ്ചേഞ്ച് ലഭ്യമാണ്!',
    account: 'Google Sign-In അല്ലെങ്കിൽ ഫോൺ നമ്പർ ഉപയോഗിച്ച് അക്കൗണ്ട് തുടങ്ങി GG PASS, Offers Mail, My Orders എന്നിവ ഉപയോഗിക്കാം.',
  },
  'mr-IN': {
    identity:
      'माझे नाव Glamour Galleria आहे! मी तुमचा मजेशीर शॉपिंग सल्लागार आहे — आमचे प्रॉडक्ट्स खरंच खूप छान आणि दर्जेदार आहेत, तुम्ही नक्की विश्वास ठेवू शकता! सांगा आज काय पाहताय?',
    found: (c, n, p) =>
      `तुमच्यासाठी ${c} छान इन-स्टॉक प्रॉडक्ट्स मिळाले आहेत! ${n} (${p}) सध्या उपलब्ध असून 8 दिवसांच्या एक्सचेंज सुविधेसह येते — कसा वाटला हा पीस?`,
    alternatives: (n, p) =>
      `तो नेमका डिझाइन सध्या स्टॉकमध्ये नाही, पण त्याच स्टाइल आणि बजेटमध्ये ${n} (${p}) उपलब्ध आहे — नक्की पहा आवडतो का ते!`,
    noStock: 'तो प्रॉडक्ट सध्या स्टॉकमध्ये नाही. तुमचा आवडता रंग, कॅटेगरी किंवा बजेट सांगा — दुसरे छान पर्याय दाखवू का?',
    overview: (c, cats, min) =>
      `glamourgalleria.top वर सध्या ${c} प्रॉडक्ट्स स्टॉकमध्ये आहेत — जसे ${cats} (किंमत ₹${min || 99} पासून). तुमचे बजेट किंवा आवड सांगा!`,
    howToBuy: 'प्रॉडक्ट निवडा, साइज आणि किंमत तपासा, आणि COD किंवा ऑनलाइन पेमेंटद्वारे ऑर्डर पूर्ण करा.',
    delivery: 'साधारण 3 ते 7 दिवसांत डिलिव्हरी होते (पत्त्यानुसार). My Orders मधून ऑर्डर ट्रॅक करता येते.',
    photoTrust:
      'प्रॉडक्ट फोटोप्रमाणेच असतो; स्क्रीन व लाइटिंगमुळे रंगात थोडा फरक दिसू शकतो. आमची क्वालिटी उत्तम आहे आणि 8 दिवसांची फोटो एक्सचेंज सुविधाही आहे!',
    account: 'Google Sign-In किंवा फोन आणि पासवर्डने खाते उघडून GG PASS, Offers Mail आणि My Orders वापरा.',
  },
  'ne-NP': {
    identity:
      'मेरो नाम Glamour Galleria हो! म तपाईंको रमाइलो शपिङ साथी हुँ — हाम्रा सामान साँच्चै नै धेरै राम्रा छन्, ढुक्क भएर विश्वास गर्न सक्नुहुन्छ! भन्नुहोस् आज के हेरौं?',
    found: (c, n, p) =>
      `तपाईंको लागि ${c} वटा इन-स्टक सामान भेटिए! ${n} (${p}) अहिले उपलब्ध छ र ८ दिनको एक्सचेन्ज सुविधा पनि छ — कस्तो लाग्यो?`,
    alternatives: (n, p) =>
      `त्यो डिजाइन अहिले स्टकमा सकिएको छ, तर त्यस्तै स्टाइलको ${n} (${p}) अहिले उपलब्ध छ — हेर्नुहोस् है मन पर्छ कि!`,
    noStock: 'त्यो सामान अहिले स्टकमा छैन। कृपया आफ्नो बजेट, रङ वा श्रेणी बताउनुहोस् — अरू राम्रो देखाऊँ?',
    overview: (c, cats, min) =>
      `glamourgalleria.top मा अहिले ${c} वटा सामान स्टकमा छन् — ${cats} (मूल्य ₹${min || 99} बाट सुरु)। आफ्नो बजेट वा रोजाइ बताउनुहोस्!`,
    howToBuy: 'सामान छान्नुहोस्, साइज र मूल्य हेर्नुहोस्, अनि COD वा अनलाइन पेमेन्टबाट अर्डर पूरा गर्नुहोस्।',
    delivery: 'सामान्यतया ३ देखि ७ दिन भित्र डेलिभरी हुन्छ। My Orders बाट लाइभ अवस्था हेर्न सकिन्छ।',
    photoTrust:
      'सामान फोटो जस्तै नै हुन्छ, स्क्रिन वा उज्यालोले रङमा सानो फरक देखिन सक्छ। गुणस्तरमा ढुक्क हुनुहोस्, ८ दिन भित्र फोटो प्रमाणसहित एक्सचेन्ज पाइन्छ!',
    account: 'Google Sign-In वा फोन र पासवर्डबाट खाता खोलेर GG PASS, Offers Mail र My Orders प्रयोग गर्न सक्नुहुन्छ।',
  },
  'or-IN': {
    identity:
      'ମୋ ନାଁ Glamour Galleria! ମୁଁ ଆପଣଙ୍କ ମଜାଦାର ସପିଂ ସାଥୀ — ଆମ ପ୍ରଡକ୍ଟଗୁଡ଼ିକର କ୍ୱାଲିଟି ସତରେ ବହୁତ ଭଲ, ଆପଣ ନିଶ୍ଚିତ ବିଶ୍ୱାସ କରିପାରିବେ! କୁହନ୍ତୁ ଆଜି କଣ ଦେଖିବେ?',
    found: (c, n, p) =>
      `ଆପଣଙ୍କ ପାଇଁ ${c}ଟି ଇନ୍-ଷ୍ଟକ୍ ପ୍ରଡକ୍ଟ ମିଳିଛି! ${n} (${p}) ଏବେ ଉପଲବ୍ଧ ଅଛି ଏବଂ ୮ ଦିନର ଏକ୍ସଚେଞ୍ଜ ସୁବିଧା ମଧ୍ୟ ଅଛି — କେମିତି ଲାଗିଲା?`,
    alternatives: (n, p) =>
      `ସେହି ନିର୍ଦ୍ଦିଷ୍ଟ ଡିଜାଇନ୍ ଏବେ ଷ୍ଟକରେ ନାହିଁ, କିନ୍ତୁ ସେହିପରି ${n} (${p}) ଉପଲବ୍ଧ ଅଛି — ଦେଖନ୍ତୁ ପସନ୍ଦ ହେଉଛି କି!`,
    noStock: 'ସେହି ପ୍ରଡକ୍ଟ ଏବେ ଷ୍ଟକରେ ନାହିଁ। ଆପଣଙ୍କ ପସନ୍ଦର ରଙ୍ଗ କିମ୍ବା ବଜେଟ୍ କୁହନ୍ତୁ — ଆଉ କିଛି ଭଲ ଦେଖାଇବି କି?',
    overview: (c, cats, min) =>
      `glamourgalleria.top ରେ ଏବେ ${c}ଟି ପ୍ରଡକ୍ଟ ଷ୍ଟକରେ ଅଛି — ${cats} (ମୂଲ୍ୟ ₹${min || 99} ରୁ ଆରମ୍ଭ)। ଆପଣଙ୍କ ବଜେଟ୍ ବା ପସନ୍ଦ କୁହନ୍ତୁ!`,
    howToBuy: 'ପ୍ରଡକ୍ଟ ବାଛନ୍ତୁ, ସାଇଜ୍ ଓ ଦାମ୍ ଦେଖନ୍ତୁ, ଏବଂ COD କିମ୍ବା ଅନଲାଇନ୍ ପେମେଣ୍ଟରେ ଅର୍ଡର କରନ୍ତୁ।',
    delivery: 'ସାଧାରଣତଃ ୩ ରୁ ୭ ଦିନ ମଧ୍ୟରେ ଡେଲିଭରି ହୁଏ। My Orders ରୁ ଷ୍ଟାଟସ୍ ଦେଖିପାରିବେ।',
    photoTrust:
      'ପ୍ରକୃତ ପ୍ରଡକ୍ଟ ଫଟୋ ପରି ଆସେ, ସ୍କ୍ରିନ୍ ଯୋଗୁଁ ରଙ୍ଗରେ ସାମାନ୍ୟ ଫରକ ହୋଇପାରେ। କ୍ୱାଲିଟି ବହୁତ ଭଲ ଏବଂ ୮ ଦିନର ଏକ୍ସଚେଞ୍ଜ ସୁବିଧା ଅଛି!',
    account: 'Google Sign-In କିମ୍ବା ଫୋନ୍ ଓ ପାସୱାର୍ଡ ଦେଇ ଆକାଉଣ୍ଟ ଖୋଲି GG PASS, Offers Mail ଏବଂ My Orders ବ୍ୟବହାର କରନ୍ତୁ।',
  },
  'pa-IN': {
    identity:
      'ਮੇਰਾ ਨਾਮ Glamour Galleria ਹੈ! ਮੈਂ ਤੁਹਾਡਾ ਮਜ਼ੇਦਾਰ ਸ਼ਾਪਿੰਗ ਸਾਥੀ ਹਾਂ — ਸਾਡੇ ਪ੍ਰੋਡਕਟ ਸੱਚਮੁੱਚ ਬਹੁਤ ਵਧੀਆ ਕੁਆਲਿਟੀ ਦੇ ਹਨ, ਤੁਸੀਂ ਪੂਰਾ ਭਰੋਸਾ ਕਰ ਸਕਦੇ ਹੋ! ਦੱਸੋ ਅੱਜ ਕੀ ਦੇਖਣਾ ਹੈ?',
    found: (c, n, p) =>
      `ਤੁਹਾਡੇ ਲਈ ${c} ਵਧੀਆ ਇਨ-ਸਟਾਕ ਪ੍ਰੋਡਕਟ ਮਿਲੇ ਹਨ! ${n} (${p}) ਹੁਣੇ ਉਪਲਬਧ ਹੈ ਅਤੇ 8-ਦਿਨਾਂ ਦੀ ਆਸਾਨ ਐਕਸਚੇਂਜ ਸਹੂਲਤ ਵੀ ਹੈ — ਕਿਹੜਾ ਪਸੰਦ ਆਇਆ?`,
    alternatives: (n, p) =>
      `ਉਹ ਖਾਸ ਡਿਜ਼ਾਈਨ ਹੁਣੇ ਸਟਾਕ ਵਿੱਚ ਖਤਮ ਹੈ, ਪਰ ਉਸੇ ਸਟਾਈਲ ਵਿੱਚ ${n} (${p}) ਉਪਲਬਧ ਹੈ — ਜ਼ਰੂਰ ਦੇਖੋ ਕਿਵੇਂ ਲੱਗਿਆ!`,
    noStock: 'ਉਹ ਪ੍ਰੋਡਕਟ ਹੁਣ ਸਟਾਕ ਵਿੱਚ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣਾ ਬਜਟ, ਰੰਗ ਜਾਂ ਕੈਟਾਗਰੀ ਦੱਸੋ — ਹੋਰ ਸੋਹਣੇ ਵਿਕਲਪ ਦਿਖਾਵਾਂ?',
    overview: (c, cats, min) =>
      `glamourgalleria.top 'ਤੇ ${c} ਪ੍ਰੋਡਕਟ ਸਟਾਕ ਵਿੱਚ ਹਨ — ਜਿਵੇਂ ${cats} (ਕੀਮਤ ₹${min || 99} ਤੋਂ ਸ਼ੁਰੂ)। ਆਪਣਾ ਬਜਟ ਜਾਂ ਪਸੰਦ ਦੱਸੋ!`,
    howToBuy: 'ਪ੍ਰੋਡਕਟ ਚੁਣੋ, ਸਾਈਜ਼ ਤੇ ਕੀਮਤ ਦੇਖੋ, ਅਤੇ COD ਜਾਂ ਆਨਲਾਈਨ ਪੇਮੈਂਟ ਨਾਲ ਆਰਡਰ ਪੂਰਾ ਕਰੋ।',
    delivery: 'ਆਮ ਤੌਰ ਤੇ 3 ਤੋਂ 7 ਦਿਨਾਂ ਵਿੱਚ ਡਿਲੀਵਰੀ ਹੁੰਦੀ ਹੈ। ਤੁਸੀਂ My Orders ਵਿੱਚ ਸਟੇਟਸ ਟਰੈਕ ਕਰ ਸਕਦੇ ਹੋ।',
    photoTrust:
      'ਅਸਲੀ ਪ੍ਰੋਡਕਟ ਫੋਟੋ ਵਰਗਾ ਹੀ ਹੁੰਦਾ ਹੈ; ਸਕ੍ਰੀਨ ਜਾਂ ਰੌਸ਼ਨੀ ਕਰਕੇ ਰੰਗ ਵਿੱਚ ਮਾਮੂਲੀ ਫ਼ਰਕ ਹੋ ਸਕਦਾ ਹੈ। ਕੁਆਲਿਟੀ ਬੇਮਿਸਾਲ ਹੈ ਤੇ 8-ਦਿਨਾਂ ਦੀ ਫੋਟੋ ਐਕਸਚੇਂਜ ਪਾਲਿਸੀ ਵੀ ਹੈ!',
    account: 'Google Sign-In ਜਾਂ ਫ਼ੋਨ ਤੇ ਪਾਸਵਰਡ ਨਾਲ ਅਕਾਊਂਟ ਬਣਾ ਕੇ GG PASS, Offers Mail ਅਤੇ My Orders ਦਾ ਫਾਇਦਾ ਲਓ।',
  },
  'ta-IN': {
    identity:
      'என் பெயர் Glamour Galleria! நான் உங்கள் ஜாலியான ஷாப்பிங் தோழன் — எங்கள் பொருட்கள் தரம் மிகவும் நன்றாக இருக்கும், நீங்கள் தைரியமாக நம்பலாம்! இன்று என்ன ஸ்டைல் பார்க்கலாம்?',
    found: (c, n, p) =>
      `உங்களுக்காக ${c} பொருட்கள் கையிருப்பில் உள்ளன! ${n} (${p}) இப்போது கிடைக்கிறது, 8 நாள் எளிதான எக்ஸ்சேஞ்ச் வசதியும் உண்டு — எப்படி இருக்கிறது?`,
    alternatives: (n, p) =>
      `அந்த குறிப்பிட்ட டிசைன் தற்போது ஸ்டாக்கில் இல்லை, ஆனால் அதே ஸ்டைலில் ${n} (${p}) கிடைக்கிறது — பாருங்கள் பிடித்திருக்கிறதா!`,
    noStock: 'அந்த பொருள் தற்போது கையிருப்பில் இல்லை. உங்கள் பட்ஜெட், நிறம் அல்லது வகையை கூறுங்கள் — வேறு அழகான தேர்வுகளை காட்டட்டுமா?',
    overview: (c, cats, min) =>
      `glamourgalleria.top-ல் ${c} பொருட்கள் ஸ்டாக்கில் உள்ளன — ${cats} (விலை ₹${min || 99} முதல்). உங்கள் பட்ஜெட் அல்லது விருப்பத்தை சொல்லுங்கள்!`,
    howToBuy: 'பொருளைத் தேர்ந்தெடுத்து அளவு மற்றும் விலையைச் சரிபார்த்து, COD அல்லது ஆன்லைன் பேமெண்ட் மூலம் ஆர்டர் செய்யுங்கள்.',
    delivery: 'பொதுவாக 3 முதல் 7 நாட்களில் டெலிவரி கிடைக்கும். My Orders பகுதியில் நிலையைக் கண்காணிக்கலாம்.',
    photoTrust:
      'பொருள் புகைப்படத்தைப் போலவே இருக்கும்; திரை வெளிச்சத்தால் சிறிய நிற வேறுபாடு இருக்கலாம். தரம் சிறந்தது மற்றும் 8 நாள் எக்ஸ்சேஞ்ச் வசதி உள்ளது!',
    account: 'Google Sign-In அல்லது போன் & பாஸ்வேர்டு மூலம் கணக்கு தொடங்கி GG PASS, Offers Mail மற்றும் My Orders பயன்படுத்தலாம்.',
  },
  'te-IN': {
    identity:
      'నా పేరు Glamour Galleria! నేను మీ సరదా షాపింగ్ స్నేహితుడిని — మా ప్రొడక్ట్స్ క్వాలిటీ నిజంగా చాలా బాగుంటుంది, మీరు నమ్మకంగా తీసుకోవచ్చు! ఈరోజు ఏం చూద్దాం?',
    found: (c, n, p) =>
      `మీ కోసం ${c} ఉత్పత్తులు స్టాక్‌లో ఉన్నాయి! ${n} (${p}) ఇప్పుడు అందుబాటులో ఉంది మరియు 8 రోజుల ఎక్స్ఛేంజ్ సౌకర్యం కూడా ఉంది — ఎలా అనిపించింది?`,
    alternatives: (n, p) =>
      `ఆ డిజైన్ ప్రస్తుతం స్టాక్‌లో లేదు, కానీ అదే స్టైల్‌లో ${n} (${p}) అందుబాటులో ఉంది — ఒకసారి చూడండి నచ్చిందో లేదో!`,
    noStock: 'ఆ ఉత్పత్తి ప్రస్తుతం స్టాక్‌లో లేదు. దయచేసి మీ బడ్జెట్, రంగు లేదా కేటగిరీ చెప్పండి — వేరే మంచివి చూపించనా?',
    overview: (c, cats, min) =>
      `glamourgalleria.top లో ${c} ప్రొడక్ట్స్ స్టాక్‌లో ఉన్నాయి — ${cats} (ధర ₹${min || 99} నుండి). మీ బడ్జెట్ లేదా స్టైల్ చెప్పండి!`,
    howToBuy: 'ప్రొడక్ట్ ఎంచుకుని సైజు, ధర చూసి, COD లేదా ఆన్‌లైన్ పేమెంట్‌తో ఆర్డర్ పూర్తి చేయండి.',
    delivery: 'సాధారణంగా 3 నుండి 7 రోజుల్లో డెలివరీ అవుతుంది. My Orders లో స్టేటస్ ట్రాక్ చేయవచ్చు.',
    photoTrust:
      'అసలు ప్రొడక్ట్ ఫోటో లాగానే ఉంటుంది; స్క్రీన్ లేదా లైటింగ్ వల్ల రంగులో స్వల్ప తేడా ఉండవచ్చు. క్వాలిటీ చాలా బాగుంటుంది మరియు 8 రోజుల ఫోటో ఎక్స్ఛేంజ్ సదుపాయం ఉంది!',
    account: 'Google Sign-In లేదా ఫోన్ & పాస్‌వర్డ్ ద్వారా ఖాతా తెరిచి GG PASS, Offers Mail మరియు My Orders ఉపయోగించండి.',
  },
  'ur-IN': {
    identity:
      'میرا نام Glamour Galleria ہے! میں آپ کا ہنس مکھ شاپنگ ساتھی ہوں — ہماری پروڈکٹس واقعی بہت شاندار ہیں، آپ بے فکر ہو کر بھروسہ کر سکتے ہیں! بتائیے آج کیا دیکھنے کا موڈ ہے؟',
    found: (c, n, p) =>
      `آپ کے لیے ${c} شاندار پروڈکٹس اسٹاک میں دستیاب ہیں! خاص طور پر ${n} (${p}) 8 دن کے آسان ایکسچینج کے ساتھ موجود ہے — کیسا لگا یہ پیس؟`,
    alternatives: (n, p) =>
      `وہ خاص ڈیزائن ابھی اسٹاک میں ختم ہے، لیکن اسی اسٹائل اور بجٹ میں ${n} (${p}) دستیاب ہے — دیکھیے پسند آتا ہے یا نہیں!`,
    noStock: 'وہ پروڈکٹ فی الحال اسٹاک میں نہیں ہے۔ براہ کرم اپنا بجٹ، رنگ یا کیٹیگری بتائیں — کچھ اور بہترین دکھاؤں؟',
    overview: (c, cats, min) =>
      `glamourgalleria.top پر اس وقت ${c} پروڈکٹس دستیاب ہیں — جیسے ${cats} (قیمت ₹${min || 99} سے شروع)۔ اپنا بجٹ یا پسند بتائیں!`,
    howToBuy: 'پروڈکٹ منتخب کریں، سائز اور قیمت چیک کریں، اور COD یا آن لائن پیمنٹ سے آرڈر مکمل کریں۔',
    delivery: 'عام طور پر 3 سے 7 دن میں ڈیلیوری ہو جاتی ہے۔ آپ My Orders میں لائیو اسٹیٹس دیکھ سکتے ہیں۔',
    photoTrust:
      'اصل پروڈکٹ تصویر جیسا ہی ہوتا ہے، بس اسکرین یا روشنی سے رنگ میں ہلکا فرق ہو سکتا ہے۔ معیار بہت عمدہ ہے اور 8 دن کی فوٹو ایکسچینج پالیسی موجود ہے!',
    account: 'Google Sign-In یا فون اور پاس ورڈ سے اکاؤنٹ بنا کر GG PASS، Offers Mail اور My Orders استعمال کریں۔',
  },
};

function getMultiLangFallbackPhrase(lang: GgVoiceLanguage) {
  return MULTI_LANG_LOCAL_PHRASES[lang];
}

function detectConversationalIntent(
  rawText: string,
  lang: GgVoiceLanguage
): {
  matched: boolean;
  remainderAfterGreeting: string;
  reply?: string;
} {
  const trimmed = rawText.normalize('NFC').trim();
  const greetingPattern =
    /^(?:hi+|hello+|hey+|helo+|hii+|namaste|namaskar|nomoshkar|salam|assalamu alaikum|good\s+(?:morning|afternoon|evening)|হাই|হ্যালো|নমস্কার|নমস্কাৰ|আসসালামু আলাইকুম|সালাম|नमस्ते|हाय|हेलो|प्रणाम|નમસ્તે|ನಮಸ್ಕಾರ|നമസ്കാരം|नमस्कार|ନମସ୍କାର|ਸਤ ਸ੍ਰੀ ਅਕਾਲ|வணக்கம்|నమస్కారం|السلام علیکم|آداب|खुलुमबाय|ᱡᱚᱦᱟᱨ|ꯈꯨꯔꯨꯝꯖꯔꯤ)[\s,!?.।]*/i;

  const hasLeadingGreeting = greetingPattern.test(trimmed);
  const remainderAfterGreeting = trimmed.replace(greetingPattern, '').trim();

  // Pure greeting
  if (hasLeadingGreeting && remainderAfterGreeting.length === 0) {
    const reply = getWelcomeMessage(lang);
    return { matched: true, remainderAfterGreeting: '', reply };
  }

  // Polite small-talk ("how are you", "who are you", "what is your name", "thanks", etc.)
  const checkText = (hasLeadingGreeting ? remainderAfterGreeting : trimmed).trim();
  const lower = checkText.toLowerCase();
  if (
    /^(?:how are you|how r u|what can you do|who are you|what is your name|what's your name|whats your name|your name|help me|help|thank you|thanks|thx|ok|okay|nice|great|bye|good bye|goodbye|kemon acho|kemon achen|tomar nam ki|apnar nam ki|tumi ke|apni ke|তোমার নাম ক[িী]|আপনার নাম ক[িী]|তুমি কে|আপনি কে|কি খবর|কেমন আছো|কেমন আছেন|ধন্যবাদ|থ্যাংকস|ঠিক আছে|कैसे हो|कैसे हैं|तुम्हारा नाम क्या है|आपका नाम क्या है|आप कौन हैं|धन्यवाद|शुक्रिया|ठीक है|बाय)[\s,!?.।]*$/i.test(
      lower
    )
  ) {
    if (
      /who are you|what is your name|what's your name|whats your name|your name|tomar nam|apnar nam|tumi ke|apni ke|তোমার নাম|আপনার নাম|তুমি কে|আপনি কে|तुम्हारा नाम|आपका नाम|आप कौन/i.test(
        lower
      )
    ) {
      const customPhrase = getMultiLangFallbackPhrase(lang);
      const reply = customPhrase
        ? customPhrase.identity
        : lang === 'hi-IN'
        ? 'मेरा नाम Glamour Galleria है! मैं यहाँ आपकी थोड़ी शरारती पर सबसे सच्ची शॉपिंग दोस्त हूँ — और हमारे प्रोडक्ट्स सच में बहुत बढ़िया हैं, आप बेफिक्र भरोसा कर सकते हैं। बताइए आज क्या खास देखने का मूड है?'
        : lang === 'bn-IN'
        ? 'আমার নাম Glamour Galleria! আমি শুধু দোকানি নই, আপনার দুষ্টুমিভরা প্রিয় শপিং বন্ধুও বটে — আর আমাদের প্রডাক্ট অনেক ভালো, আপনি বিশ্বাস করতে পারবেন। বলুন তো, আজ কী নিয়ে আপনার মনে খুশি লাগিয়ে দেব?'
        : lang === 'en-IN'
        ? "My name is Glamour Galleria! Think of me as your playful, style-obsessed shopkeeper friend — and honestly, our collection is genuinely awesome quality you can trust with closed eyes. So tell me, what's catching your eye today?"
        : getWelcomeMessage(lang);
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    if (/thank|thanks|thx|ধন্যবাদ|থ্যাংকস|धन्यवाद|शुक्रिया/i.test(lower)) {
      const reply =
        lang === 'hi-IN'
          ? 'अरे वाह, दिल खुश कर दिया! Glamour Galleria में कभी भी कोई नया रंग, साइज़ या मज़ेदार गपशप करनी हो तो आवाज़ दे देना — अब आगे क्या देखें?'
          : lang === 'bn-IN'
          ? 'আরে বাহ, মনটাই ভালো করে দিলেন! আমাদের প্রডাক্ট অনেক ভালো, আপনি বিশ্বাস করতে পারবেন — এখন বলুন আর কোন রঙ বা স্টাইল দেখিয়ে আপনাকে অবাক করে দেব?'
          : lang === 'en-IN'
          ? "Aww, you're making me blush! Anytime you want another color, size, or a cheeky style recommendation, I'm right here — what shall we explore next?"
          : getWelcomeMessage(lang);
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    if (/how are you|how r u|kemon ach|কেমন আছ|कैसे ह/i.test(lower)) {
      const reply =
        lang === 'hi-IN'
          ? 'मैं तो बिल्कुल चकाचक हूँ, और नए कलेक्शन देखकर मूड और भी रंगीन हो गया है! वैसे बताइए, आज कोई खास फंक्शन आ रहा है या बस खुद को पैम्पर करने का मन है?'
          : lang === 'bn-IN'
          ? 'আমি তো দারুণ ফুরফুরে মেজাজে আছি, নতুন কালেকশনগুলো দেখে আরও খুশি লাগছে! তা আপনার দিন কেমন যাচ্ছে — আজ কি নিজেকেই কোনো সুন্দর উপহার দেওয়ার প্ল্যান নাকি কারো জন্য গিফট খুঁজছেন?'
          : lang === 'en-IN'
          ? "I'm sparkling with energy today, especially with all these fresh styles around me! How's your day going — shopping for an upcoming celebration or just treating yourself?"
          : getWelcomeMessage(lang);
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    if (/what can you do|^help[\s?!.]*$|^help me/i.test(lower)) {
      const customPhrase = getMultiLangFallbackPhrase(lang);
      const reply = customPhrase
        ? customPhrase.identity
        : lang === 'hi-IN'
        ? 'मेरा नाम Glamour Galleria है! आप मुझसे कपड़े, साड़ी, ज्वेलरी, डिलीवरी या दुनिया-जहान की कोई भी बात पूछ सकते हैं — और हाँ, हमारे प्रोडक्ट्स सच में बहुत अच्छे हैं, आप पूरा भरोसा कर सकते हैं। बताइए किस टॉपिक से शुरू करें?'
        : lang === 'bn-IN'
        ? 'আমার নাম Glamour Galleria! আপনার পছন্দের শাড়ি-জামা খুঁজে দেওয়া থেকে শুরু করে ডেলিভারি, ৮ দিনের এক্সচেঞ্জ বা যেকোনো সাধারণ গল্পগুজব — সব কিছুতেই আছি পাশে। আজ কোনটা দিয়ে শুরু করবেন?'
        : lang === 'en-IN'
        ? "My name is Glamour Galleria! From hunting down the prettiest sarees or budget deals to answering everyday questions or policy queries (yes, including our 8-day photo exchange!), I'm all yours. What are you curious about first?"
        : getWelcomeMessage(lang);
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    if (/bye|goodbye|good bye|বাই|बाय/i.test(lower)) {
      const reply =
        lang === 'hi-IN'
          ? 'अच्छा चलते-चलते बताइए, खाली हाथ जा रहे हैं या कुछ पसंद आया? फिर जल्दी आना Glamour Galleria पर!'
          : lang === 'bn-IN'
          ? 'আবার দেখা হবে নিশ্চয়ই! যাওয়ার আগে বলুন তো, আজ কোন কালেকশনটা সবচেয়ে মনে ধরেছে? খুব তাড়াতাড়ি ফিরবেন কিন্তু!'
          : lang === 'en-IN'
          ? 'Leaving so soon? Before you go, tell me which style stole your heart — and hurry back to Glamour Galleria anytime!'
          : getWelcomeMessage(lang);
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    const reply =
      lang === 'hi-IN'
        ? 'जी बिल्कुल! बताइए आपको किस रंग, साइज़ या बजट में कुछ मज़ेदार कलेक्शन दिखाऊँ, या कोई और सवाल है?'
        : lang === 'bn-IN'
        ? 'একদম! বলুন তো এবার কোন রঙ, বাজেট বা ক্যাটাগরির প্রোডাক্ট দেখিয়ে আপনার মন জয় করি, নাকি অন্য কোনো প্রশ্ন আছে?'
        : lang === 'en-IN'
        ? 'You got it! What color, price range, or fun style should we check out next — or got another question for me?'
        : getWelcomeMessage(lang);
    return { matched: true, remainderAfterGreeting: '', reply };
  }

  return {
    matched: false,
    remainderAfterGreeting: hasLeadingGreeting ? remainderAfterGreeting : trimmed,
  };
}

function buildLiveCatalogSummary<T extends GgVoiceProductItem>(
  catalogItems: T[],
  mentionedCategory?: string
): {
  totalActive: number;
  inStockCount: number;
  categoryCount: number;
  topCategoriesText: string;
  minPrice: number;
  maxPrice: number;
  discountedCount: number;
  catInStockCount: number;
  catMinPrice: number;
  catMaxPrice: number;
  catSizesText: string;
} {
  const inStock = catalogItems.filter(isItemInStock);
  const categories = Array.from(
    new Set(inStock.map((it) => it.category).filter(Boolean))
  );
  const prices = inStock.map((it) => Number(it.price)).filter((p) => p > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
  const discountedCount = inStock.filter(
    (it) => it.originalPrice && it.originalPrice > it.price
  ).length;

  const catItems = mentionedCategory
    ? inStock.filter((it) => it.category === mentionedCategory)
    : [];
  const catPrices = catItems.map((it) => Number(it.price)).filter((p) => p > 0);
  const catSizes = Array.from(
    new Set(
      catItems
        .flatMap((it) =>
          String(it.size || '')
            .split(/[\s,/|-]+/)
            .map((s) => s.trim().toUpperCase())
        )
        .filter((s) => s.length > 0 && s.length <= 6)
    )
  ).slice(0, 6);

  return {
    totalActive: catalogItems.length,
    inStockCount: inStock.length,
    categoryCount: categories.length,
    topCategoriesText: categories.slice(0, 7).join(', '),
    minPrice,
    maxPrice,
    discountedCount,
    catInStockCount: catItems.length,
    catMinPrice: catPrices.length > 0 ? Math.min(...catPrices) : 0,
    catMaxPrice: catPrices.length > 0 ? Math.max(...catPrices) : 0,
    catSizesText: catSizes.join(', '),
  };
}

function buildFaqResponse<T extends GgVoiceProductItem>(
  rawLower: string,
  lang: GgVoiceLanguage,
  catalogItems: T[],
  tone: GgUserTone
): { action: GgAssistantActionType; spokenReply: string; displayReply: string } | null {
  const lower = rawLower.normalize('NFC');
  const summary = buildLiveCatalogSummary(catalogItems);
  const empathy =
    tone === 'frustrated'
      ? lang === 'bn-IN'
        ? 'আপনার অসুবিধার জন্য সত্যিই দুঃখিত — চিন্তা করবেন না, এখনই সমাধান বলে দিচ্ছি। '
        : lang === 'hi-IN'
        ? 'असुविधा के लिए हमें खेद है — चिंता न करें, मैं तुरंत सही जानकारी दे रही हूँ। '
        : "I'm really sorry for the trouble — let me help you right away. "
      : '';

  if (
    (/\b(reset|clear all|clear filter|clear search|show all products|all products|start over|new search)\b/i.test(
      lower
    ) &&
      !/\b(password|otp|account|pin)\b/i.test(lower)) ||
    /(সব দেখাও|সব প্রো?ডাক্ট|নতুন করে শুরু|फिल्टर हटाओ|सब दिखाओ)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'सभी फ़िल्टर हटा दिए गए हैं। अब आप पूरा कैटलॉग देख सकते हैं।'
        : lang === 'bn-IN'
        ? 'সব ফিল্টার রিসেট করা হয়েছে। এখন আপনি glamourgalleria.top-এর সব প্রোডাক্ট দেখতে পারবেন।'
        : 'Cleared all filters so you can explore the full live collection on glamourgalleria.top.';
    return { action: 'reset', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(offers mail|offer mail|email offers|mail offers)\b/i.test(lower) ||
    /(অফার মেল|অফার মেইল|ऑफर मेल)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? `glamourgalleria.top पर Offers Mail के ज़रिए कस्टमर्स को लेटेस्ट सेल और खास डिस्काउंट की जानकारी सीधे मिलती है! अभी हमारे स्टोर में ${summary.discountedCount} प्रोडक्ट्स पर शानदार डिस्काउंट चल रहा है।`
        : lang === 'bn-IN'
        ? `glamourgalleria.top-এর Offers Mail-এর মাধ্যমে গ্রাহকরা সরাসরি নতুন সেল ও এক্সক্লুসিভ ডিসকাউন্টের খবর পান! এই মুহূর্তে স্টোরে ${summary.discountedCount}টি প্রোডাক্টে লাইভ ডিসকাউন্ট চলছে।`
        : `Our Offers Mail keeps shoppers updated with fresh deals on glamourgalleria.top! Right now we also have ${summary.discountedCount} live discounted items in stock ready to explore.`;
    return { action: 'offers', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(offer|offers|discount|sale|coupon|promo|deal|deals)\b/i.test(lower) ||
    /(অফার|ডিসকাউন্ট|ছাড়|ऑफर|छूट|सेल)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? `यहाँ glamourgalleria.top के आज के ${summary.discountedCount || ''} खास डिस्काउंट और ऑफ़र प्रोडक्ट्स दिखाए जा रहे हैं।`
        : lang === 'bn-IN'
        ? `এখন glamourgalleria.top-এর আজকের সেরা ডিসকাউন্ট ও অফার প্রোডাক্টগুলো দেখানো হচ্ছে।`
        : `Here are the top active discount deals on glamourgalleria.top right now!`;
    return { action: 'offers', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(my cart|open cart|view cart|shopping bag|open bag)\b/i.test(lower) ||
    /(কার্ট দেখাও|কার্ট খোলো|कार्ट दिखाओ)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'आपका शॉपिंग कार्ट खोल रहे हैं ताकि आप अपने आइटम और टोटल देख सकें।'
        : lang === 'bn-IN'
        ? 'আপনার শপিং কার্ট খোলা হচ্ছে যাতে আপনি আপনার পছন্দের প্রোডাক্ট ও মোট দাম দেখতে পারেন।'
        : 'Opening your shopping cart on glamourgalleria.top so you can review your items.';
    return { action: 'cart', spokenReply: reply, displayReply: reply };
  }

  // Trust & Product Quality Reassurance ("is product quality good / trustworthy?")
  if (
    /\b(good quality|quality good|trustworthy|reliable|genuine|original|worth buying|can i trust|real or fake|trust your|products good)\b/i.test(
      lower
    ) ||
    /(?:প্রো?ডাক্ট|কোয়ালিটি|জিনিস|কাপড়).*(?:ভালো|কেমন|আসল|নকল|বিশ্বাস|ভরসা|টেকে|ঠিকঠাক)|বিশ্বাস\s*কর|ভরসা\s*কর|(?:प्रोडक्ट|क्वालिटी|सामान).*(?:अच्छा|अच्छी|असली|नकली|भरोसा|विश्वास|कैसा)/i.test(
      lower
    )
  ) {
    const customPhrase = getMultiLangFallbackPhrase(lang);
    const reply = customPhrase
      ? customPhrase.photoTrust
      : empathy +
        (lang === 'hi-IN'
          ? 'अरे बिल्कुल, हमारे प्रोडक्ट्स बहुत अच्छे हैं, आप बेफिक्र होकर विश्वास कर सकते हैं! हम खुद क्वालिटी चुनकर लिस्ट करते हैं, और मन की तसल्ली के लिए डिलीवरी के 8 दिन के अंदर फोटो प्रूफ़ के साथ आसान एक्सचेंज भी देते हैं। वैसे बताइए, किस चीज़ की क्वालिटी को लेकर मन में सवाल था?'
          : lang === 'bn-IN'
          ? 'আমাদের প্রডাক্ট অনেক ভালো, আপনি বিশ্বাস করতে পারবেন! প্রতিটি কালেকশন আমরা নিজেরা যাচাই করে রাখি, আর আপনার নিশ্চিন্ততার জন্য ডেলিভারির পর ৮ দিনের ফটো-প্রুফ সহজ এক্সচেঞ্জ তো থাকছেই। বলুন তো, কোন প্রোডাক্টটা আপনার বেশি মনে ধরেছে?'
          : "Our products are genuinely top-notch quality, and you can completely trust us! We curate every piece carefully and back it up with Cash on Delivery and an 8-day photo-proof exchange policy. Which item caught your eye so far?");
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Photo vs. Actual Product quality/trust reassurance + 8-day exchange policy
  if (
    /\b(same as photo|same as picture|look like.*photo|look like.*image|exact.*photo|exact.*picture|real.*photo|actual product|different from photo)\b/i.test(
      lower
    ) ||
    /(?:ছবি|ফটো|ইমেজ|পিক).*(?:যেমন|মতো|একই|রকম|সেরকম|আসল|কোয়ালিটি|ভালো|হবে\s*তো)|(?:যেমন|দেখছি|দেখাচ্ছে).*ছবি|(?:फोटो|तस्वीर).*(?:जैसा|असली|सही|रंग|क्वालिटी)/i.test(
      lower
    )
  ) {
    const customPhrase = getMultiLangFallbackPhrase(lang);
    const reply = customPhrase
      ? customPhrase.photoTrust
      : empathy +
        (lang === 'hi-IN'
          ? 'जी हाँ, असली प्रोडक्ट का डिज़ाइन और स्टाइल फोटो जैसा ही मिलता है, बस फ़ोन स्क्रीन या लाइटिंग की वजह से रंग में हल्का फ़र्क दिख सकता है। हमारे प्रोडक्ट्स बहुत अच्छे हैं, आप भरोसा कर सकते हैं — और 8 दिन का फोटो एक्सचेंज भी मिलता है! किस आइटम को चेक कर रहे हैं?'
          : lang === 'bn-IN'
          ? 'আমাদের প্রডাক্ট অনেক ভালো, আপনি বিশ্বাস করতে পারবেন! আসল প্রোডাক্টের ডিজাইন ও স্টাইল ছবির মতোই থাকে — স্ক্রিনের আলোর জন্য রঙ সামান্য এদিক-ওদিক লাগলেও ৮ দিনের ফটো-প্রুফ এক্সচেঞ্জ একদম সাথেই আছে। কোনটা পছন্দ হয়েছে বলুন?'
          : "Yes, the actual product matches the listed design and style—and honestly, our quality is something you can really trust! Screen brightness can make shades vary a tiny bit, yet you're always protected by our 8-day photo-proof exchange. Want me to check a specific item?");
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Visual / Camera Image Search feature question
  if (
    /\b(camera|visual search|image search|photo search|search by photo|upload photo to search)\b/i.test(
      lower
    ) ||
    /(ক্যামেরা সার্চ|ছবি দিয়ে খোঁজ|ফটো সার্চ|कैमरा सर्च|फोटो से खोज)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'जी हाँ! ऊपर सर्च बार में GG AI के बिल्कुल पास कैमरा आइकन है — उस पर टैप करके आप किसी भी ड्रेस, साड़ी, ज्वेलरी या जूते की फ़ोटो अपलोड या क्लिक करके उससे मिलते-जुलते प्रोडक्ट तुरंत ढूँढ सकते हैं।'
        : lang === 'bn-IN'
        ? 'হ্যাঁ অবশ্যই! উপরে স্টিকি সার্চ বারে GG AI-এর ঠিক পাশেই ক্যামেরা বাটন আছে — সেখানে যেকোনো পোশাক, শাড়ি, গয়না বা জুতোর ছবি দিলে বা তুললে রঙ ও স্টাইল মিলিয়ে একই রকম প্রোডাক্ট খুঁজে পাবেন।'
        : 'Yes! Tap the Camera icon right beside GG AI inside our sticky top search bar to upload or snap any photo — it instantly finds visually matching styles and colors from our live store.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // How to Buy / Order step-by-step guide
  if (
    /\b(how to shop|how to order|how to buy|how do i buy|how do i order|steps to order|steps to buy|search bar|product details|view details)\b/i.test(
      lower
    ) ||
    /(?:কিনব|কিনতে|অর্ডার\s*করব|অর্ডার\s*করতে|কেনাকাটা).*(?:কি\s*কি|কী\s*কী|কীভাবে|কিভাবে|প্রসেস|ধাপ|করতে\s*হবে|হ[যয়])|সার্চ বার|প্রো?ডাক্ট ডিটেইলস|कैसे खरीदें|ऑर्डर कैसे करें|प्रोडक्ट खरीदने|सर्च बार|কেনেকৈ অৰ্ডাৰ|કેવી રીતે ઓર્ડર|ಹೇಗೆ ಆರ್ಡರ್|എങ്ങനെ ഓർഡർ|कसे ऑर्डर|कसरी अर्डर|କିପରି ଅର୍ଡର|ਕਿਵੇਂ ਆਰਡਰ|எப்படி ஆர்டர்|ఎలా ఆర్డర్|آرڈر کیسے/i.test(
      lower
    )
  ) {
    const customPhrase = getMultiLangFallbackPhrase(lang);
    const reply = customPhrase
      ? customPhrase.howToBuy
      : lang === 'hi-IN'
      ? 'glamourgalleria.top पर खरीदना बहुत आसान है! पहले प्रोडक्ट ब्राउज़ या सर्च करें, फिर उस पर टैप करके साइज़, डिटेल्स और कीमत (₹) देखें, ऑर्डर प्लेस करें, और कैश ऑन डिलीवरी (COD) या ऑनलाइन पेमेंट चुनकर चेकआउट पूरा करें।'
      : lang === 'bn-IN'
      ? 'glamourgalleria.top-এ কেনাকাটা খুব সহজ! প্রথমে সার্চ বার, ক্যামেরা আইকন বা ব্রাউজ করে পছন্দের প্রোডাক্ট দেখুন, ট্যাপ করে সাইজ, ডিটেইলস ও দাম (₹) যাচাই করে অর্ডার করুন, এরপর Cash on Delivery (COD) বা অনলাইন পেমেন্ট বেছে চেকআউট সম্পন্ন করুন।'
      : 'Buying on glamourgalleria.top is simple! Browse or search a product, tap it to check details, size, and INR price, place your order, choose Cash on Delivery (COD) or online payment, and complete checkout.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Account Creation, Google Sign-In, Phone/Password, & Conditional Password Recovery
  if (
    /\b(login|log in|sign in|signup|sign up|register|create account|open account|forgot password|reset password|otp|google sign|phone login)\b/i.test(
      lower
    ) ||
    /(?:account|accounts|অ্যাকাউন্ট|একাউন্ট).*(?:খুল|বানাব|তৈরি|করব|ক্রিয়েট|create|open|register|login|khulbo|khulbe)|(?:লগইন|সাইন\s*ইন|রেজিস্টার|পাসওয়ার্ড ভুলে|ওটিপি|लॉगिन|साइन इन|अकाउंट कैसे|रजिस्टर|पासवर्ड भूल|ओटीपी)/i.test(
      lower
    )
  ) {
    const customPhrase = getMultiLangFallbackPhrase(lang);
    const reply = customPhrase
      ? customPhrase.account
      : lang === 'hi-IN'
      ? 'glamourgalleria.top पर आप Google Sign-In से एक क्लिक में, या अपने मोबाइल नंबर, पासवर्ड और वैकल्पिक ईमेल (बिना किसी sign-up OTP के) से अकाउंट बना सकते हैं। पासवर्ड भूलने पर लिंक्ड ईमेल हो तो Email OTP और ईमेल न होने पर मोबाइल + अकाउंट/सिक्योरिटी वेरिफिकेशन से पासवर्ड रीसेट हो जाता है।'
      : lang === 'bn-IN'
      ? 'glamourgalleria.top-এ আপনি Google Sign-In দিয়ে এক ক্লিকে, অথবা মোবাইল নম্বর, পাসওয়ার্ড ও ঐচ্ছিক ইমেইল দিয়ে (সাইন-আপে কোনো OTP ছাড়াই) অ্যাকাউন্ট খুলতে পারবেন। পাসওয়ার্ড ভুলে গেলে ইমেইল যুক্ত থাকলে Email OTP, আর ইমেইল না থাকলে মোবাইল নম্বর ও অ্যাকাউন্ট/সিকিউরিটি যাচাইয়ের মাধ্যমে সহজেই পাসওয়ার্ড রিসেট করা যায়।'
      : 'You can sign in with Google or create an account using your mobile number, password, and an optional email (no OTP required during sign-up). If you forget your password, linked-email accounts verify via Email OTP while accounts without an email use mobile + account or security verification.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Track orders & My Orders
  if (
    /\b(track order|track my order|open my orders|my order|my orders|order status|order tracking|where is my order)\b/i.test(
      lower
    ) ||
    /(অর্ডার স্ট্যাটাস|আমার অর্ডার|অর্ডার ট্র্যাক|অর্ডার কোথায়|मेरा ऑर्डर|ऑर्डर ट्रैक|ऑर्डर कहाँ)/i.test(
      lower
    )
  ) {
    const reply =
      empathy +
      (lang === 'hi-IN'
        ? 'आप अपने साइन्ड-इन अकाउंट के My Orders सेक्शन से लाइव डिलीवरी स्टेटस ट्रैक कर सकते हैं, ऑर्डर डिटेल्स देख सकते हैं और डिलीवरी के बाद 8-दिन के एक्सचेंज की रिक्वेस्ट भी कर सकते हैं।'
        : lang === 'bn-IN'
        ? 'আপনি আপনার সাইন-ইন করা অ্যাকাউন্টের My Orders সেকশন থেকে সরাসরি লাইভ অর্ডার স্ট্যাটাস ট্র্যাক করতে পারবেন এবং ডেলিভারির পর ৮ দিনের এক্সচেঞ্জ অনুরোধও করতে পারবেন।'
        : 'You can track live delivery status anytime from My Orders inside your signed-in glamourgalleria.top customer account, where you can also manage 8-day exchange requests after delivery.');
    return { action: 'orders', spokenReply: reply, displayReply: reply };
  }

  // Delivery Timeline (honest shipping window without false promises + My Orders tracking)
  if (
    /\b(delivery time|delivery days|how many days|how long.*deliver|when will.*deliver|when.*reach|estimated delivery|shipping time|dispatch time)\b/i.test(
      lower
    ) ||
    /(?:কত\s*দিন|কতদিন|কবে|কত\s*সম[যয়]|কতক্ষণ).*(?:ডেলিভারি|পৌঁছ|পাবো|পাও[যয়]া|হ[যয়]|আসবে|লাগবে)|ডেলিভারি.*(?:কত\s*দিন|কতদিন|কবে|সম[যয়]|হ[যয়]|লাগবে)|(?:कितने दिन|कब तक).*(?:डिलीवर|डिलीवरी|मिलेगा|आएगा)|ডেলিভাৰী কিমান দিনত|ડિલિવરી કેટલા દિવસમાં|ಡೆಲಿವರಿ ಎಷ್ಟು ದಿನ|ഡെലിവറി എത്ര ദിവസ|डिलिव्हरी किती दिवसांत|डेलिभरी कति दिनमा|ଡେଲିଭରି କେତେ ଦିନ|ਡਿਲੀਵਰੀ ਕਿੰਨੇ ਦਿਨਾਂ|டெலிவரி எத்தனை நாள்|డెలివరీ ఎన్ని రోజుల్లో|ڈیلیوری کتنے دنوں/i.test(
      lower
    )
  ) {
    const customPhrase = getMultiLangFallbackPhrase(lang);
    const reply = customPhrase
      ? customPhrase.delivery
      : empathy +
        (lang === 'hi-IN'
          ? 'आमतौर पर glamourgalleria.top पर डिलीवरी में करीब 3 से 7 दिन लगते हैं, हालांकि सटीक समय आपके लोकेशन और प्रोडक्ट की उपलब्धता पर निर्भर करता है। ऑर्डर के बाद आप अपने अकाउंट के My Orders सेक्शन से लाइव स्टेटस ट्रैक कर सकते हैं।'
          : lang === 'bn-IN'
          ? 'সাধারণত glamourgalleria.top-এ ডেলিভারি পেতে প্রায় ৩ থেকে ৭ দিন সময় লাগে, তবে নির্দিষ্ট সময় আপনার এলাকা ও প্রোডাক্টের অ্যাভেইলেবিলিটির ওপর নির্ভর করে। অর্ডারের পর আপনার অ্যাকাউন্টের My Orders সেকশন থেকেই ডেলিভারি স্ট্যাটাস ট্র্যাক করতে পারবেন।'
          : 'Standard delivery on glamourgalleria.top usually takes around 3 to 7 days, though exact timing depends on your location and product availability. Once placed, you can track your order anytime in My Orders inside your customer account.');
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // 8-Day Exchange Policy with Photo Upload Proof
  if (
    /\b(return|exchange|refund|policy|damaged|wrong item|photo proof|photo upload)\b/i.test(
      lower
    ) ||
    /(রিটার্ন|এক্সচেঞ্জ|ফেরত|বদল|পলিসি|নিয়ম|ছবি আপলোড|रिटर्न|एक्सचेंज|वापसी|पॉलिसी|फोटो अपलोड)/i.test(
      lower
    )
  ) {
    const reply =
      empathy +
      (lang === 'hi-IN'
        ? 'glamourgalleria.top पर डिलीवरी के बाद 8-दिन की आसान एक्सचेंज पॉलिसी मिलती है। आप अपने अकाउंट के My Orders से फोटो प्रूफ़ अपलोड और व्हाट्सऐप नंबर के साथ सीधे एक्सचेंज रिक्वेस्ट सबमिट कर सकते हैं!'
        : lang === 'bn-IN'
        ? 'glamourgalleria.top-এ ডেলিভারির পর ৮ দিনের সহজ এক্সচেঞ্জ পলিসি রয়েছে। আপনি My Orders-এ গিয়ে প্রোডাক্টের ছবি (ফটো প্রুফ) ও হোয়াটসঅ্যাপ নম্বর দিয়ে সরাসরি এক্সচেঞ্জের অনুরোধ করতে পারবেন।'
        : 'glamourgalleria.top provides an 8-day easy exchange policy after delivery! Just open My Orders in your customer account, upload photo proof of the item, add your WhatsApp number, and submit your request.');
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // GG PASS Membership & Free Delivery Benefits
  if (
    /\b(gg pass|delivery pass|membership|subscription|free delivery|shipping fee|delivery charge)\b/i.test(
      lower
    ) ||
    /(ডেলিভারি পাস|মেম্বারশিপ|ফ্রি ডেলিভারি|ডেলিভারি চার্জ|জিজি পাস|डिलीवरी पास|मेंबरशिप|फ्री डिलीवरी|डिलीवरी चार्ज)/i.test(
      lower
    )
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'हमारे GG PASS मेंबरशिप की कीमत केवल ₹99 है और यह 28 दिनों के लिए वैलिड रहता है। एक बार एक्टिव होने पर आपको एलिजिबल ऑर्डर्स पर ₹0 डिलीवरी चार्ज (फ्री डिलीवरी) का लाभ मिलता है।'
        : lang === 'bn-IN'
        ? 'আমাদের GG PASS মেম্বারশিপ কার্ডের দাম মাত্র ₹99 এবং এর মেয়াদ ২৮ দিন। অ্যাক্টিভেট করলে যোগ্য অর্ডারগুলোতে ফ্রি ডেলিভারি (₹0 ডেলিভারি চার্জ) সুবিধা পাবেন। সাইন-ইন করা অ্যাকাউন্ট থেকেই এটি চালু করা যায়।'
        : 'Our GG PASS membership card is ₹99 for 28 days and unlocks Free Delivery on eligible orders! Once activated and verified from your signed-in customer account, you enjoy ₹0 delivery charges for 28 days.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Payment Methods (COD / Online Checkout)
  if (
    /\b(cod|cash on delivery|payment|pay|upi|checkout|online payment)\b/i.test(lower) ||
    /(ক্যাশ অন ডেলিভারি|পেমেন্ট|অনলাইন পেমেন্ট|চেকআউট|টাকা দেবো|হাতে টাকা|कैश ऑन डिलीवरी|पेमेंट|ऑनलाइन पेमेंट|यूपीआई)/i.test(
      lower
    )
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'glamourgalleria.top पर आप कैश ऑन डिलीवरी (COD) और ऑनलाइन UPI पेमेंट दोनों तरीकों से सुरक्षित चेकआउट कर सकते हैं। GG PASS के साथ एलिजिबल ऑर्डर्स पर फ्री डिलीवरी भी मिलती है।'
        : lang === 'bn-IN'
        ? 'glamourgalleria.top-এ আপনি ক্যাশ অন ডেলিভারি (COD) এবং অনলাইন UPI চেকআউট—উভয় মাধ্যমেই সহজে অর্ডার করতে পারবেন। সাথে যোগ্য অর্ডারে GG PASS ফ্রি ডেলিভারি সুবিধাও রয়েছে।'
        : 'glamourgalleria.top supports both Cash on Delivery (COD) and secure online checkout via UPI! Just add products to your cart and pick your preferred payment option at checkout.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Support & Contact Guidance
  if (
    /\b(support|customer care|customer service|contact|helpline|complaint|report|issue|problem|whatsapp)\b/i.test(
      lower
    ) ||
    /(সাপোর্ট|কাস্টমার কেয়ার|যোগাযোগ|হেল্পলাইন|সমস্যা|অভিযোগ|হোয়াটসঅ্যাপ|सपोर्ट|कस्टमर केयर|संपर्क|शिकायत|समस्या)/i.test(
      lower
    )
  ) {
    const reply =
      empathy +
      (lang === 'hi-IN'
        ? 'सहायता के लिए आप अपने कस्टमर अकाउंट के Support Chat में मैसेज भेज सकते हैं या My Orders से फोटो के साथ एक्सचेंज/हेल्प रिक्वेस्ट सबमिट कर सकते हैं।'
        : lang === 'bn-IN'
        ? 'যেকোনো সাহায্যের জন্য আপনার অ্যাকাউন্টের Support Chat-এ মেসেজ করতে পারেন অথবা My Orders থেকে ছবি আপলোড করে সরাসরি এক্সচেঞ্জ বা হেল্প রিকোয়েস্ট পাঠাতে পারেন।'
        : 'For help with any order, size, or exchange, open Support Chat inside your customer account on glamourgalleria.top or submit a help/exchange request with photos from My Orders.');
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Live Inventory / Price Range / Available Sizes for a Category or Whole Store
  const mentionedCat = detectCategoryFromTerms(lower);
  const isLiveCatalogStatsQuestion =
    /\b(how many|stock count|price range|starting price|available sizes|what sizes|how much does|total products)\b/i.test(
      lower
    ) ||
    /(কতগুলো|কয়টা|কত টাকা থেকে|কোন কোন সাইজ|স্টকে কত|দাম কত থেকে|कितने प्रोडक्ट|प्राइस रेंज|कौन से साइज|कीमत कहाँ से)/i.test(
      lower
    );

  if (isLiveCatalogStatsQuestion) {
    if (mentionedCat) {
      const catStats = buildLiveCatalogSummary(catalogItems, mentionedCat);
      if (catStats.catInStockCount > 0) {
        const sizeNote = catStats.catSizesText
          ? ` Sizes in stock: ${catStats.catSizesText}.`
          : '';
        const reply =
          lang === 'hi-IN'
            ? `अभी हमारे पास ${mentionedCat} के ${catStats.catInStockCount} प्रोडक्ट्स इन-स्टॉक हैं, कीमत ₹${catStats.catMinPrice} से ₹${catStats.catMaxPrice} तक है।${catStats.catSizesText ? ` उपलब्ध साइज़: ${catStats.catSizesText}।` : ''} क्या मैं आपको ये दिखाऊँ?`
            : lang === 'bn-IN'
            ? `এই মুহূর্তে আমাদের স্টোরে ${mentionedCat}-এর ${catStats.catInStockCount}টি প্রোডাক্ট ইন-স্টক আছে, দাম ₹${catStats.catMinPrice} থেকে ₹${catStats.catMaxPrice} পর্যন্ত।${catStats.catSizesText ? ` উপলব্ধ সাইজ: ${catStats.catSizesText}।` : ''} চাইলে এখনই দেখিয়ে দিতে পারি!`
            : `We currently have ${catStats.catInStockCount} in-stock items in ${mentionedCat}, priced from ₹${catStats.catMinPrice} to ₹${catStats.catMaxPrice}.${sizeNote} Want me to show you the top picks?`;
        return { action: 'faq', spokenReply: reply, displayReply: reply };
      }
    }
    const storeReply =
      lang === 'hi-IN'
        ? `अभी glamourgalleria.top पर ${summary.inStockCount} इन-स्टॉक प्रोडक्ट्स ${summary.categoryCount} कैटेगरी में उपलब्ध हैं, कीमत ₹${summary.minPrice} से शुरू होती है और ${summary.discountedCount} आइटम्स पर डिस्काउंट चल रहा है।`
        : lang === 'bn-IN'
        ? `এই মুহূর্তে glamourgalleria.top-এ ${summary.categoryCount}টি ক্যাটাগরিতে মোট ${summary.inStockCount}টি প্রোডাক্ট ইন-স্টক আছে, দাম শুরু হচ্ছে মাত্র ₹${summary.minPrice} থেকে এবং ${summary.discountedCount}টি প্রোডাক্টে চলছে বিশেষ ছাড়!`
        : `Right now glamourgalleria.top has ${summary.inStockCount} in-stock products across ${summary.categoryCount} active categories, starting at ₹${summary.minPrice} (with ${summary.discountedCount} items currently on discount).`;
    return { action: 'faq', spokenReply: storeReply, displayReply: storeReply };
  }

  // Website Overview & Available Products / Categories (using live catalog data)
  if (
    /\b(categories|category|what products|which products|available products|what do you sell|what items|what collections|what is this website|about website|about site|about glamourgalleria|glamour galleria|glamourgalleria)\b/i.test(
      lower
    ) ||
    /(?:কী\s*কী|কি\s*কি|কী\s*ধরনের|কি\s*ধরনের|কোন\s*কোন).*(?:ক্যাটাগরি|প্রো?ডাক্ট|জিনিস|কালেকশন|পাও[যয়]া|আছে|মেলে|বিক্রি)|প্রো?ডাক্ট.*(?:পাও[যয়]া|আছে|মেলে)|(?:ki\s*ki|kon\s*kon).*(?:product|collection|pawa|ache|mile)|ওয়েবসাইট সম্পর্কে|ওয়েবসাইটে কী আছে|क्या क्या मिलता|कौन सी कैटेगरी|कौन-कौन से प्रोडक्ट|वेबसाइट के बारे|কি কি সামগ্ৰী|કઈ કઈ પ્રોડક્ટ્સ|ಯಾವ ಉತ್ಪನ್ನಗಳು|എന്തെല്ലാം ഉൽപ്പന്നങ്ങൾ|कोणकोणती उत्पादने|के के सामान|କଣ କଣ ପ୍ରଡକ୍ଟ|ਕਿਹੜੇ ਕਿਹੜੇ ਪ੍ਰੋਡਕਟ|என்னென்ன பொருட்கள்|ఏమేమి ప్రొడక్ట్స్|کون کون سی چیزیں/i.test(
      lower
    )
  ) {
    const liveCatList = summary.topCategoriesText
      ? summary.topCategoriesText
      : "Sarees, Kurtis & Ethnic Wear, Winter Wear, Tops, Shoes, Cosmetics, Perfumes, and Women's Jewellery";
    const priceSnippet =
      summary.inStockCount > 0 && summary.minPrice > 0
        ? ` (${summary.inStockCount} live items in stock starting at ₹${summary.minPrice})`
        : '';
    const customPhrase = getMultiLangFallbackPhrase(lang);
    const reply = customPhrase
      ? customPhrase.overview(summary.inStockCount, liveCatList, summary.minPrice)
      : lang === 'hi-IN'
      ? `glamourgalleria.top पर अभी ${summary.inStockCount} इन-स्टॉक प्रोडक्ट्स उपलब्ध हैं — जैसे ${liveCatList} (कीमत ₹${summary.minPrice || 99} से शुरू)। अपना बजट, कैटेगरी या पसंद का स्टाइल बताइए तो मैं तुरंत बेस्ट ऑप्शंस दिखाऊँ!`
      : lang === 'bn-IN'
      ? `glamourgalleria.top-এ এখন ${summary.inStockCount}টি ইন-স্টক প্রোডাক্ট রয়েছে — এর মধ্যে ${liveCatList} সহ নানা ফ্যাশন ও লাইফস্টাইল কালেকশন পাবেন (দাম শুরু ₹${summary.minPrice || 99} থেকে)। আপনার বাজেট, ক্যাটাগরি বা পছন্দের স্টাইল বললে এখনই সেরাগুলো দেখিয়ে দিচ্ছি!`
      : `On glamourgalleria.top, we currently have ${summary.inStockCount} in-stock products across ${liveCatList}${priceSnippet}. Share your budget, category, or preferred style and I'll pick the best matches for you!`;
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  return null;
}

function buildPersuasiveReason<T extends GgVoiceProductItem>(
  item: T,
  context: {
    detectedCategory?: string;
    detectedSize?: string;
    isAlternative?: boolean;
  }
): string {
  const parts: string[] = [];
  if (item.originalPrice && item.originalPrice > item.price) {
    const pct = Math.round(
      ((item.originalPrice - item.price) / item.originalPrice) * 100
    );
    if (pct >= 5) parts.push(`${pct}% OFF`);
  }
  if (context.detectedCategory && item.category === context.detectedCategory) {
    parts.push(`Matches ${item.category}`);
  } else if (context.isAlternative) {
    parts.push(`Great ${item.category} pick`);
  }
  if (item.color) {
    parts.push(item.color);
  }
  if (context.detectedSize && item.size?.toUpperCase().includes(context.detectedSize)) {
    parts.push(`Size ${context.detectedSize} ready`);
  } else if (item.highlighted) {
    parts.push('Popular choice');
  } else if (item.isGold) {
    parts.push('Gold collection');
  } else {
    parts.push('In stock · 8-day exchange');
  }
  return parts.slice(0, 3).join(' · ');
}

function applyToneToProductReply(
  baseReply: string,
  tone: GgUserTone,
  lang: GgVoiceLanguage,
  isFollowUpRefinement: boolean
): string {
  if (lang !== 'bn-IN' && lang !== 'hi-IN' && lang !== 'en-IN') {
    return baseReply;
  }
  if (isFollowUpRefinement) {
    const contextIntro =
      lang === 'bn-IN'
        ? 'আগের পছন্দের সাথে মিলিয়ে ফিল্টার করলাম — '
        : lang === 'hi-IN'
        ? 'आपकी पिछली पसंद के हिसाब से फ़िल्टर किया है — '
        : 'Narrowing down from your earlier picks — ';
    return `${contextIntro}${baseReply}`;
  }
  if (tone === 'confused') {
    const intro =
      lang === 'bn-IN'
        ? 'একদম চিন্তা করবেন না, আমি সেরাটা বেছে দিচ্ছি — '
        : lang === 'hi-IN'
        ? 'बिल्कुल चिंता न करें, मैं आपके लिए सही विकल्प चुन देती हूँ — '
        : 'No worries at all, let me help you decide — ';
    return `${intro}${baseReply}`;
  }
  if (tone === 'urgent') {
    const intro =
      lang === 'bn-IN'
        ? 'তাড়াতাড়ি দরকার বুঝেছি — '
        : lang === 'hi-IN'
        ? 'आपको जल्दी चाहिए, इसलिए तुरंत तैयार विकल्प देखें — '
        : 'Got it, you need this soon — ';
    return `${intro}${baseReply}`;
  }
  if (tone === 'price_sensitive') {
    const intro =
      lang === 'bn-IN'
        ? 'বাজেটের মধ্যে সেরা ডিল খুঁজে দিলাম — '
        : lang === 'hi-IN'
        ? 'आपके बजट के हिसाब से शानदार बचत वाले विकल्प — '
        : 'Picked great-value options with your budget in mind — ';
    return `${intro}${baseReply}`;
  }
  return baseReply;
}

function selectCatalogCandidatesForGemini<T extends GgVoiceProductItem>(
  catalogItems: T[],
  rawText: string,
  localResult: GgAssistantResult<T>,
  memory?: GgConversationMemory,
  screenContext?: GgScreenContext
): {
  catalogSummary: {
    totalActive: number;
    inStockCount: number;
    categoryCount: number;
    categories: string[];
    minPrice: number;
    maxPrice: number;
    discountedCount: number;
  };
  catalogCandidates: Array<{
    id: string;
    name: string;
    category: string;
    price: number;
    originalPrice?: number;
    stockQty?: number;
    size?: string;
    audience?: string;
    snippet?: string;
  }>;
} {
  const summary = buildLiveCatalogSummary(
    catalogItems,
    localResult.detectedCategory || memory?.category || screenContext?.activeCategory
  );
  const inStock = catalogItems.filter(isItemInStock);
  const categories = Array.from(new Set(inStock.map((it) => it.category).filter(Boolean)));
  const byId = new Map<string, T>(catalogItems.map((it) => [it.id, it]));

  const chosenMap = new Map<string, T>();
  const addItem = (item?: T) => {
    if (!item || !item.id || chosenMap.has(item.id) || chosenMap.size >= 45) return;
    chosenMap.set(item.id, item);
  };

  // 0. Prioritize currently viewed product & visible storefront products on customer's screen
  if (screenContext?.viewingProduct?.id) {
    addItem(byId.get(screenContext.viewingProduct.id));
  }
  if (Array.isArray(screenContext?.visibleProducts)) {
    for (const vp of screenContext.visibleProducts.slice(0, 8)) {
      if (vp?.id) addItem(byId.get(vp.id));
    }
  }

  // 1. Prioritize products matched locally (in-stock search or alternative picks)
  for (const it of localResult.matchedProducts) {
    addItem(it);
  }

  // 2. Include relevant OUT_OF_STOCK matches so Gemini knows exact OOS titles
  const cleanTokens = normalizeBengaliHindiDigits(rawText)
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  for (const it of catalogItems) {
    if (isItemInStock(it)) continue;
    const hay = `${it.name} ${it.category} ${it.description || ''}`.toLowerCase();
    if (
      (localResult.outOfStockItemName && it.name === localResult.outOfStockItemName) ||
      cleanTokens.some((tok) => hay.includes(tok))
    ) {
      addItem(it);
    }
    if (chosenMap.size >= 16) break;
  }

  // 3. Include in-stock items from active, remembered, or on-screen category
  const activeCat =
    localResult.detectedCategory ||
    memory?.category ||
    (screenContext?.activeCategory && screenContext.activeCategory !== 'ALL'
      ? screenContext.activeCategory
      : undefined);
  if (activeCat) {
    for (const it of inStock) {
      if (it.category === activeCat) addItem(it);
      if (chosenMap.size >= 30) break;
    }
  }

  // 4. Fill remaining slots with highlighted, discounted, and diverse category picks
  const sortedRest = [...inStock].sort((a, b) => {
    const scoreB =
      (b.highlighted ? 40 : 0) +
      (b.originalPrice && b.originalPrice > b.price ? 25 : 0) +
      (Number(b.orderCount) || 0) * 3;
    const scoreA =
      (a.highlighted ? 40 : 0) +
      (a.originalPrice && a.originalPrice > a.price ? 25 : 0) +
      (Number(a.orderCount) || 0) * 3;
    return scoreB - scoreA;
  });
  for (const it of sortedRest) {
    addItem(it);
    if (chosenMap.size >= 45) break;
  }

  const catalogCandidates = Array.from(chosenMap.values()).map((it) => ({
    id: it.id,
    name: it.name,
    category: it.category,
    price: Number(it.price || 0),
    ...(it.originalPrice && it.originalPrice > it.price
      ? { originalPrice: Number(it.originalPrice) }
      : {}),
    ...(it.stockQty !== undefined ? { stockQty: Number(it.stockQty) } : {}),
    ...(it.size ? { size: String(it.size) } : {}),
    audience: inferProductAudience(it),
    ...(it.description ? { snippet: String(it.description).replace(/\s+/g, ' ').slice(0, 90) } : {}),
  }));

  return {
    catalogSummary: {
      totalActive: summary.totalActive,
      inStockCount: summary.inStockCount,
      categoryCount: summary.categoryCount,
      categories,
      minPrice: summary.minPrice,
      maxPrice: summary.maxPrice,
      discountedCount: summary.discountedCount,
    },
    catalogCandidates,
  };
}

type GeminiClientErrorCode =
  | 'RATE_LIMITED'
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'UPSTREAM_ERROR';

type ServerGeminiAttemptResult<T extends GgVoiceProductItem> =
  | { ok: true; result: GgAssistantResult<T> }
  | {
      ok: false;
      errorCode: GeminiClientErrorCode;
      status: number;
      serverMessage: string;
    };

function buildLocalizedGeminiErrorReply(
  language: GgVoiceLanguage,
  code: GeminiClientErrorCode
): string {
  const isRate = code === 'RATE_LIMITED';
  const isConfig = code === 'MISSING_API_KEY' || code === 'INVALID_API_KEY';

  switch (language) {
    case 'bn-IN':
      if (isRate) {
        return 'এই মুহূর্তে অনেক কাস্টমার একসাথে প্রশ্ন করছেন, তাই Gemini AI-এর রেট লিমিট সাময়িকভাবে পূর্ণ হয়ে গেছে। দয়া করে কয়েক সেকেন্ড অপেক্ষা করে আবার আপনার প্রশ্নটি পাঠান।';
      }
      if (isConfig) {
        return 'সার্ভারে Gemini AI পরিষেবাটি সঠিকভাবে কনফিগার করা নেই বা API Key ভ্যালিড নয়। অনুগ্রহ করে স্টোর অ্যাডমিনকে সার্ভার সেটিংস পরীক্ষা করতে বলুন।';
      }
      return 'দুঃখিত, এই মুহূর্তে Gemini AI সার্ভার থেকে উত্তর পাওয়া যায়নি (নেটওয়ার্ক বা সার্ভার সাময়িকভাবে ব্যস্ত)। অনুগ্রহ করে একটু পর আবার আপনার প্রশ্নটি লিখুন বা বলুন।';

    case 'hi-IN':
      if (isRate) {
        return 'अभी बहुत ज़्यादा लोग एक साथ सवाल पूछ रहे हैं, इसलिए Gemini AI की रेट लिमिट अस्थायी रूप से पूरी हो गई है। कृपया कुछ सेकंड रुककर अपना सवाल दोबारा भेजें।';
      }
      if (isConfig) {
        return 'सर्वर पर Gemini AI सेवा सही से कॉन्फ़िगर नहीं है या API Key मान्य नहीं है। कृपया स्टोर एडमिन से सर्वर सेटिंग जांचने के लिए कहें।';
      }
      return 'माफ़ कीजिए, अभी Gemini AI सर्वर से जवाब नहीं मिल पाया। कृपया थोड़ी देर बाद अपना सवाल फिर से पूछें।';

    case 'en-IN':
      if (isRate) {
        return 'Gemini AI is currently handling heavy traffic and hit a temporary rate limit. Please wait a few seconds and try your question again.';
      }
      if (isConfig) {
        return 'The Gemini AI service is not configured properly on the server. Please ask the store administrator to verify the server AI key and try again.';
      }
      return 'Sorry, I could not reach Gemini AI right now due to a temporary server or network issue. Please try asking your question again in a moment.';

    case 'as-IN':
      return isRate
        ? 'এই মুহূৰ্তত Gemini AI-ত ভিৰ বেছি হোৱাৰ বাবে সাময়িকভাৱে ব্যস্ত আছে। অনুগ্ৰহ কৰি অলপ পিছত পুনৰ চেষ্টা কৰক।'
        : isConfig
        ? 'চাৰ্ভাৰত Gemini AI সেৱা সঠিকভাৱে সংযোগ কৰা হোৱা নাই। অনুগ্ৰহ কৰি পুনৰ পৰীক্ষা কৰি চেষ্টা কৰক।'
        : 'ক্ষমা কৰিব, এই মুহূৰ্তত Gemini AI চাৰ্ভাৰৰ পৰা উত্তৰ পোৱা নগ’ল। অনুগ্ৰহ কৰি অলপ সময় পিছত আকৌ চেষ্টা কৰক।';

    case 'gu-IN':
      return isRate
        ? 'અત્યારે Gemini AI પર વધુ ટ્રાફિક હોવાથી થોડો વિલંબ છે. કૃપા કરીને થોડી સેકંડ પછી ફરી પ્રયાસ કરો.'
        : isConfig
        ? 'સર્વર પર Gemini AI સેવા યોગ્ય રીતે સેટ નથી. કૃપા કરીને સર્વર સેટિંગ ચકાસો.'
        : 'માફ કરશો, અત્યારે Gemini AI સર્વર સાથે કનેક્ટ થઈ શક્યું નથી. કૃપા કરીને થોડી વાર પછી ફરી પૂછો.';

    case 'kn-IN':
      return isRate
        ? 'ಪ್ರಸ್ತುತ Gemini AI ನಲ್ಲಿ ಹೆಚ್ಚಿನ ಬಳಕೆ ಇರುವುದರಿಂದ ತಾತ್ಕಾಲಿಕ ಮಿತಿ ತಲುಪಿದೆ. ದಯವಿಟ್ಟು ಕೆಲವು ಸೆಕೆಂಡುಗಳ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
        : isConfig
        ? 'ಸರ್ವರ್‌ನಲ್ಲಿ Gemini API Key ಸರಿಯಾಗಿ ಹೊಂದಿಸಲಾಗಿಲ್ಲ ಅಥವಾ ಮಾನ್ಯವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.'
        : 'ಕ್ಷಮಿಸಿ, ತಾತ್ಕಾಲಿಕ ಸರ್ವರ್ ಸಮಸ್ಯೆಯಿಂದ Gemini AI ನಿಂದ ಉತ್ತರ ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಕೇಳಿ.';

    case 'ml-IN':
      return isRate
        ? 'ഇപ്പോൾ Gemini AI-യിൽ തിരക്ക് കൂടുതലായതിനാൽ താൽക്കാലിക പരിധി എത്തിയിട്ടുണ്ട്. ദയവായി കുറച്ച് സെക്കൻഡുകൾക്ക് ശേഷം വീണ്ടും ശ്രമിക്കുക.'
        : isConfig
        ? 'സെർവറിൽ Gemini API Key ശരിയായി സജ്ജീകരിച്ചിട്ടില്ല. ദയവായി സെർവർ കോൺഫിഗറേഷൻ പരിശോധിക്കുക.'
        : 'ക്ഷമിക്കണം, താൽക്കാലിക സാങ്കേതിക തടസ്സം കാരണം Gemini AI-യിൽ നിന്ന് മറുപടി ലഭിച്ചില്ല. ദയവായി അൽപസമയത്തിന് ശേഷം വീണ്ടും ചോദിക്കുക.';

    case 'mr-IN':
      return isRate
        ? 'सध्या Gemini AI वर जास्त लोड असल्याने तात्पुरती मर्यादा आली आहे. कृपया काही सेकंदांनी तुमचा प्रश्न पुन्हा विचारा.'
        : isConfig
        ? 'सर्व्हरवर Gemini API Key योग्यरीत्या सेट केलेली नाही किंवा अवैध आहे. कृपया सर्व्हर सेटिंग तपासा.'
        : 'माफ करा, सध्या Gemini AI सर्व्हरशी संपर्क होऊ शकला नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.';

    case 'ne-NP':
      return isRate
        ? 'अहिले Gemini AI मा धेरै अनुरोध आएकाले अस्थायी सीमा पुगेको छ। कृपया केही सेकेन्डपछि फेरि प्रयास गर्नुहोस्।'
        : isConfig
        ? 'सर्भरमा Gemini API Key मिलेको छैन वा मान्य छैन। कृपया सर्भर सेटिङ जाँच गर्नुहोस्।'
        : 'माफ गर्नुहोस्, अहिले Gemini AI सर्भरबाट जवाफ पाउन सकिएन। कृपया एकछिनपछि फेरि सोध्नुहोस्।';

    case 'or-IN':
      return isRate
        ? 'ଏବେ Gemini AI ରେ ଅଧିକ ବ୍ୟବହାର ଥିବାରୁ ସାମୟିକ ସୀମା ପୂରଣ ହୋଇଛି। ଦୟାକରି କିଛି ସେକେଣ୍ଡ ପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
        : isConfig
        ? 'ସର୍ଭରରେ Gemini API Key ଠିକ୍ ଭାବରେ ସେଟ୍ ହୋଇନାହିଁ। ଦୟାକରି ଯାଞ୍ଚ କରନ୍ତୁ।'
        : 'କ୍ଷମା କରିବେ, ଏବେ Gemini AI ସର୍ଭରରୁ ଉତ୍ତର ମିଳିପାରିଲା ନାହିଁ। ଦୟାକରି ଟିକେ ପରେ ପୁଣି ପଚାରନ୍ତୁ।';

    case 'pa-IN':
      return isRate
        ? 'ਇਸ ਵੇਲੇ Gemini AI ਉੱਤੇ ਜ਼ਿਆਦਾ ਲੋਡ ਹੋਣ ਕਰਕੇ ਅਸਥਾਈ ਰੇਟ ਲਿਮਿਟ ਆ ਗਈ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਕੁਝ ਸਕਿੰਟਾਂ ਬਾਅਦ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।'
        : isConfig
        ? 'ਸਰਵਰ ਉੱਤੇ Gemini API Key ਸਹੀ ਤਰੀਕੇ ਨਾਲ ਸੈੱਟ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਸਰਵਰ ਸੈਟਿੰਗ ਚੈੱਕ ਕਰੋ।'
        : 'ਮਾਫ਼ ਕਰਨਾ, ਇਸ ਵੇਲੇ Gemini AI ਸਰਵਰ ਤੋਂ ਜਵਾਬ ਨਹੀਂ ਮਿਲ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਥੋੜ੍ਹੀ ਦੇਰ ਬਾਅਦ ਦੁਬਾਰਾ ਪੁੱਛੋ।';

    case 'ta-IN':
      return isRate
        ? 'தற்போது Gemini AI-ல் அதிக பயன்பாடு உள்ளதால் தற்காலிக வரம்பு எட்டப்பட்டுள்ளது. தயவுசெய்து சில வினாடிகள் கழித்து மீண்டும் முயற்சிக்கவும்.'
        : isConfig
        ? 'சர்வரில் Gemini API Key சரியாக அமைக்கப்படவில்லை அல்லது செல்லுபடியாகவில்லை. தயவுசெய்து சரிபார்க்கவும்.'
        : 'மன்னிக்கவும், தற்காலிக சர்வர் அல்லது நெட்வொர்க் பிரச்சனையால் இப்போது Gemini AI பதிலை பெற முடியவில்லை. சிறிது நேரத்திற்கு பிறகு மீண்டும் கேட்கவும்.';

    case 'te-IN':
      return isRate
        ? 'ప్రస్తుతం Gemini AI పై ఎక్కువ ట్రాఫిక్ ఉన్నందున తాత్కాలిక పరిమితికి చేరుకుంది. దయచేసి కొన్ని సెకన్ల తర్వాత మళ్లీ ప్రయత్నించండి.'
        : isConfig
        ? 'సర్వర్‌లో Gemini API Key సరిగ్గా సెటప్ చేయబడలేదు లేదా చెల్లుబాటు కావడం లేదు. దయచేసి తనిఖీ చేయండి.'
        : 'క్షమించండి, తాత్కాలిక సర్వర్ సమస్య వల్ల ప్రస్తుతం Gemini AI నుండి సమాధానం రాలేదు. దయచేసి కాసేపటి తర్వాత మళ్లీ అడగండి.';

    case 'ur-IN':
      return isRate
        ? 'اس وقت Gemini AI پر زیادہ رش ہونے کی وجہ سے عارضی حد پوری ہو گئی ہے۔ براہ کرم چند سیکنڈ بعد دوبارہ کوشش کریں۔'
        : isConfig
        ? 'سرور پر Gemini API Key درست طریقے سے سیٹ نہیں ہے یا قابل قبول نہیں ہے۔ براہ کرم سرور کی ترتیب چیک کریں۔'
        : 'معذرت، عارضی سرور یا نیٹ ورک مسئلے کی وجہ سے اس وقت Gemini AI سے جواب موصول نہیں ہو سکا۔ براہ کرم تھوڑی دیر بعد دوبارہ سوال کریں۔';

    case 'brx-IN':
    case 'doi-IN':
    case 'kok-IN':
    case 'mai-IN':
    case 'sa-IN':
      return isRate
        ? 'अभी Gemini AI पर अधिक अनुरोध आ रहे हैं। कृपया कुछ सेकंड प्रतीक्षा करके पुनः प्रयास करें।'
        : isConfig
        ? 'सर्वर पर Gemini API Key सही से सेट नहीं है। कृपया सर्वर कॉन्फ़िगरेशन जाँचें।'
        : 'क्षमा करें, अभी Gemini AI सर्वर से उत्तर प्राप्त नहीं हो सका। कृपया थोड़ी देर बाद फिर प्रयास करें।';

    case 'ks-IN':
    case 'sd-IN':
      return isRate
        ? 'اس وقت Gemini AI پر زیادہ رش کی وجہ سے تھوڑی دیر بعد دوبارہ کوشش کریں۔'
        : 'معذرت، اس وقت Gemini AI سرور سے رابطہ نہیں ہو سکا۔ براہ کرم تھوڑی دیر بعد دوبارہ کوشش کریں۔';

    case 'mni-IN':
    case 'sat-IN':
      return isRate
        ? 'Gemini AI এ এখন প্রচুর অনুরোধ আসায় কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।'
        : 'এই মুহূর্তে Gemini AI সার্ভার থেকে উত্তর পাওয়া যাচ্ছে না। দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন।';

    default:
      return isRate
        ? 'Gemini AI is currently experiencing high demand. Please wait a few seconds and try again.'
        : 'Sorry, Gemini AI is temporarily unavailable right now. Please try again in a moment.';
  }
}

async function tryServerGeminiAssistant<T extends GgVoiceProductItem>(params: {
  rawText: string;
  language: GgVoiceLanguage;
  catalogItems: T[];
  isBangladesh: boolean;
  bdtRate: number;
  isFirstInteraction: boolean;
  conversationMemory?: GgConversationMemory;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
  screenContext?: GgScreenContext;
  imageBase64?: string;
  imageMimeType?: string;
  localResult: GgAssistantResult<T>;
}): Promise<ServerGeminiAttemptResult<T>> {
  const {
    rawText,
    language,
    catalogItems,
    isBangladesh,
    bdtRate,
    isFirstInteraction,
    conversationMemory,
    conversationHistory,
    screenContext,
    imageBase64,
    imageMimeType,
    localResult,
  } = params;

  const cleanUserText = String(rawText || '').trim();
  const hasImage = Boolean(imageBase64 && String(imageBase64).trim());
  if (!cleanUserText && !hasImage) {
    return {
      ok: false,
      errorCode: 'UPSTREAM_ERROR',
      status: 400,
      serverMessage: 'Empty query',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 24_000);

  try {
    const { catalogSummary, catalogCandidates } = selectCatalogCandidatesForGemini(
      catalogItems,
      cleanUserText,
      localResult,
      conversationMemory,
      screenContext
    );

    const compactScreenContext = screenContext
      ? {
          portalView: screenContext.portalView,
          sectionTab: screenContext.sectionTab,
          accountTab: screenContext.accountTab,
          activeCategory: screenContext.activeCategory,
          activeSubCategory: screenContext.activeSubCategory,
          activeGender: screenContext.activeGender,
          activePriceRange: screenContext.activePriceRange,
          searchQuery: screenContext.searchQuery,
          viewingProduct: screenContext.viewingProduct
            ? {
                id: screenContext.viewingProduct.id,
                name: screenContext.viewingProduct.name,
                category: screenContext.viewingProduct.category,
                subCategory: screenContext.viewingProduct.subCategory,
                price: screenContext.viewingProduct.price,
                originalPrice: screenContext.viewingProduct.originalPrice,
                color: screenContext.viewingProduct.color,
                size: screenContext.viewingProduct.size,
                stockQty: screenContext.viewingProduct.stockQty,
                snippet: screenContext.viewingProduct.snippet?.slice(0, 100),
              }
            : null,
          visibleProducts: (screenContext.visibleProducts || []).slice(0, 8).map((vp) => ({
            id: vp.id,
            name: vp.name,
            category: vp.category,
            price: vp.price,
            originalPrice: vp.originalPrice,
            color: vp.color,
            size: vp.size,
            stockQty: vp.stockQty,
          })),
        }
      : undefined;

    const cleanHistory = (conversationHistory || [])
      .filter((turn) => Boolean(turn && String(turn.text || '').trim()))
      .slice(-10);

    const body = JSON.stringify({
      message: cleanUserText,
      selectedLanguage: language,
      language,
      isFirstInteraction,
      isBangladesh,
      bdtRate,
      history: cleanHistory,
      memory: conversationMemory || { turnCount: 0 },
      screenContext: compactScreenContext,
      ...(hasImage ? { imageBase64, imageMimeType: imageMimeType || 'image/jpeg' } : {}),
      catalogSummary,
      catalogCandidates,
    });
    const response = await fetch(resolveApiUrl('/api/ai?action=chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body,
    });

    let rawJson: Record<string, unknown> = {};
    try {
      rawJson = (await response.json()) as Record<string, unknown>;
    } catch {
      rawJson = {};
    }

    if (!response.ok) {
      const serverCode = String(rawJson.code || '').trim().toUpperCase();
      const serverMsg = String(rawJson.error || `HTTP ${response.status}`).trim();
      const mappedCode: GeminiClientErrorCode =
        response.status === 429 || serverCode === 'RATE_LIMITED'
          ? 'RATE_LIMITED'
          : response.status === 503 || serverCode === 'MISSING_API_KEY'
          ? 'MISSING_API_KEY'
          : response.status === 401 || response.status === 403 || serverCode === 'INVALID_API_KEY'
          ? 'INVALID_API_KEY'
          : 'UPSTREAM_ERROR';
      return {
        ok: false,
        errorCode: mappedCode,
        status: response.status,
        serverMessage: serverMsg,
      };
    }

    const data = rawJson as {
      source?: string;
      reply?: string;
      replyLanguage?: string;
      action?: string;
      recommendedProductIds?: unknown;
      recommendedReasons?: Record<string, string>;
      isAlternativeRecommendation?: boolean;
      outOfStockItemName?: string;
      searchQuery?: string;
      detectedCategory?: string;
      detectedGender?: GgGenderFilter;
      detectedColor?: string;
      detectedSize?: string;
      maxPrice?: number;
    };

    const replyText = String(data?.reply || '').trim();
    if (!replyText) {
      return {
        ok: false,
        errorCode: 'UPSTREAM_ERROR',
        status: 502,
        serverMessage: 'Gemini returned an empty reply.',
      };
    }

    // Anti-echo protection: reject verbatim echo of the customer's prompt
    if (cleanUserText && replyText.toLowerCase() === cleanUserText.toLowerCase()) {
      return {
        ok: false,
        errorCode: 'UPSTREAM_ERROR',
        status: 502,
        serverMessage: 'Gemini echoed prompt verbatim.',
      };
    }

    const allowedActions = new Set<GgAssistantActionType>([
      'chat',
      'search',
      'alternatives',
      'offers',
      'reset',
      'cart',
      'orders',
      'faq',
    ]);
    const action: GgAssistantActionType = allowedActions.has(data.action as GgAssistantActionType)
      ? (data.action as GgAssistantActionType)
      : 'chat';

    // Strictly lock replyLanguage to customer's selectedLanguage
    const replyLanguage: GgVoiceLanguage = getGgLanguageOption(language).code;

    const catalogById = new Map<string, T>();
    for (const item of catalogItems) {
      catalogById.set(item.id, item);
    }

    const geminiIds = Array.isArray(data.recommendedProductIds)
      ? data.recommendedProductIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];

    let matchedProducts = geminiIds
      .map((id) => catalogById.get(id))
      .filter((item): item is T => Boolean(item && isItemInStock(item)))
      .slice(0, 6);

    if (
      matchedProducts.length === 0 &&
      (action === 'search' || action === 'alternatives' || action === 'offers') &&
      localResult.matchedProducts.length > 0
    ) {
      matchedProducts = localResult.matchedProducts;
    }

    const isShoppingAction =
      action === 'search' || action === 'alternatives' || action === 'offers';
    const detectedCategory =
      data.detectedCategory || (isShoppingAction ? localResult.detectedCategory : undefined);
    const detectedGender =
      data.detectedGender || (isShoppingAction ? localResult.detectedGender : undefined);
    const detectedColor =
      data.detectedColor || (isShoppingAction ? localResult.detectedColor : undefined);
    const detectedSize =
      data.detectedSize || (isShoppingAction ? localResult.detectedSize : undefined);
    const maxPrice =
      typeof data.maxPrice === 'number' && data.maxPrice > 0
        ? data.maxPrice
        : isShoppingAction
        ? localResult.maxPrice
        : undefined;

    const isAlternativeRecommendation =
      Boolean(data.isAlternativeRecommendation) || action === 'alternatives';

    const recommendedReasons: Record<string, string> = {};
    for (const item of matchedProducts) {
      const geminiReason = data.recommendedReasons?.[item.id];
      recommendedReasons[item.id] =
        geminiReason ||
        localResult.recommendedReasons[item.id] ||
        buildPersuasiveReason(item, {
          detectedCategory,
          detectedSize,
          isAlternative: isAlternativeRecommendation,
        });
    }

    const prevTurnCount = conversationMemory?.turnCount || 0;
    const mergedMemory: GgConversationMemory =
      action === 'reset'
        ? { turnCount: prevTurnCount + 1 }
        : {
            ...(conversationMemory || {}),
            category: detectedCategory ?? conversationMemory?.category,
            gender: detectedGender ?? conversationMemory?.gender,
            color: detectedColor ?? conversationMemory?.color,
            size: detectedSize ?? conversationMemory?.size,
            maxPrice: maxPrice ?? conversationMemory?.maxPrice,
            lastMatchedProductIds:
              matchedProducts.length > 0
                ? matchedProducts.map((m) => m.id)
                : conversationMemory?.lastMatchedProductIds,
            lastAction: action,
            turnCount: prevTurnCount + 1,
          };

    recordGgAiLearnedInteraction({
      rawQuery: cleanUserText,
      language: replyLanguage,
      detectedCategory,
      detectedPriceRange: isShoppingAction ? localResult.detectedPriceRange : undefined,
      action,
      matchedTokensCount: matchedProducts.length,
    });

    return {
      ok: true,
      result: {
        action,
        replyLanguage,
        userQuery: cleanUserText,
        appliedSearchQuery:
          data.searchQuery ||
          (isShoppingAction ? localResult.appliedSearchQuery || detectedCategory || '' : ''),
        matchedProducts,
        recommendedReasons,
        totalMatchCount: isShoppingAction
          ? Math.max(matchedProducts.length, localResult.totalMatchCount)
          : matchedProducts.length,
        isAlternativeRecommendation,
        outOfStockItemName:
          data.outOfStockItemName ||
          (isAlternativeRecommendation ? localResult.outOfStockItemName : undefined),
        detectedCategory,
        detectedGender,
        detectedPriceRange: isShoppingAction ? localResult.detectedPriceRange : undefined,
        detectedSize,
        detectedColor,
        detectedTone: localResult.detectedTone,
        maxPrice,
        updatedMemory: mergedMemory,
        isError: false,
        spokenReply: formatSpokenTextFromDisplay(replyText),
        displayReply: replyText,
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      status: 0,
      serverMessage: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function processGgAiVoiceQuery<T extends GgVoiceProductItem>(params: {
  rawText: string;
  language: GgVoiceLanguage;
  catalogItems: T[];
  currencySymbol?: string;
  isBangladesh?: boolean;
  bdtRate?: number;
  isFirstInteraction?: boolean;
  conversationMemory?: GgConversationMemory;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
  screenContext?: GgScreenContext;
  imageBase64?: string;
  imageMimeType?: string;
  useServerAi?: boolean;
  externalResponder?: GgExternalAiResponder;
}): Promise<GgAssistantResult<T>> {
  const localResult = await evaluateGgAiVoiceQuery(params);
  const shouldUseServerAi =
    params.useServerAi !== undefined ? params.useServerAi : typeof window !== 'undefined';

  const hasImage = Boolean(params.imageBase64 && String(params.imageBase64).trim());
  const lockedLang = getGgLanguageOption(params.language).code;

  if (shouldUseServerAi && (localResult.userQuery || hasImage)) {
    const attempt = await tryServerGeminiAssistant({
      rawText: params.rawText,
      language: lockedLang,
      catalogItems: params.catalogItems,
      isBangladesh: Boolean(params.isBangladesh),
      bdtRate: params.bdtRate ?? 1.4,
      isFirstInteraction: Boolean(params.isFirstInteraction),
      conversationMemory: params.conversationMemory,
      conversationHistory: params.conversationHistory,
      screenContext: params.screenContext,
      imageBase64: params.imageBase64,
      imageMimeType: params.imageMimeType,
      localResult,
    });

    if (attempt.ok) {
      return attempt.result;
    }

    const failedAttempt = attempt as Extract<ServerGeminiAttemptResult<T>, { ok: false }>;
    console.warn(
      `[GG AI] Server Gemini request did not succeed (status=${failedAttempt.status}, code=${failedAttempt.errorCode}): ${failedAttempt.serverMessage}`
    );

    const errMsg = buildLocalizedGeminiErrorReply(lockedLang, failedAttempt.errorCode);
    return {
      action: 'chat',
      replyLanguage: lockedLang,
      userQuery: String(params.rawText || '').trim(),
      appliedSearchQuery: '',
      matchedProducts: [],
      recommendedReasons: {},
      totalMatchCount: 0,
      isAlternativeRecommendation: false,
      updatedMemory: params.conversationMemory || { turnCount: 0 },
      isError: true,
      errorCode: failedAttempt.errorCode,
      spokenReply: formatSpokenTextFromDisplay(errMsg),
      displayReply: errMsg,
    };
  }

  if (hasImage && !localResult.userQuery) {
    const imgFallback =
      localResult.replyLanguage === 'bn-IN'
        ? 'ছবিটি দেখেছি! এই মুহূর্তে লাইভ ইমেজ বিশ্লেষণ পাওয়া যাচ্ছে না — তবে আপনি চাইলে উপরের সার্চ বারের ক্যামেরা বাটন দিয়ে ভিজ্যুয়াল সার্চ করতে পারেন অথবা লিখে বা বলে প্রোডাক্ট খুঁজতে পারেন।'
        : localResult.replyLanguage === 'hi-IN'
        ? 'मैंने आपकी फ़ोटो देख ली है! अभी लाइव इमेज एनालिसिस उपलब्ध नहीं है — आप ऊपर सर्च बार के कैमरा बटन से विज़ुअल सर्च कर सकते हैं या लिखकर/बोलकर पूछ सकते हैं।'
        : 'I received your photo! Live image analysis is temporarily unavailable right now — you can use the Camera icon in the search bar for visual product search, or type/speak your question.';
    return {
      ...localResult,
      action: 'chat',
      matchedProducts: [],
      totalMatchCount: 0,
      spokenReply: imgFallback,
      displayReply: imgFallback,
    };
  }

  return localResult;
}

async function evaluateGgAiVoiceQuery<T extends GgVoiceProductItem>(params: {
  rawText: string;
  language: GgVoiceLanguage;
  catalogItems: T[];
  currencySymbol?: string;
  isBangladesh?: boolean;
  bdtRate?: number;
  isFirstInteraction?: boolean;
  conversationMemory?: GgConversationMemory;
  screenContext?: GgScreenContext;
  externalResponder?: GgExternalAiResponder;
}): Promise<GgAssistantResult<T>> {
  const {
    rawText,
    language,
    catalogItems,
    currencySymbol = '₹',
    isBangladesh = false,
    bdtRate = 1.4,
    conversationMemory,
    screenContext,
    externalResponder,
  } = params;

  const learningProfile = readGgAiLearningProfile();
  const userQuery = String(rawText || '').trim();
  const replyLanguage = resolveEffectiveLanguage(userQuery, language);
  const detectedTone = analyzeUserTone(userQuery);

  const prevMemory: GgConversationMemory = conversationMemory || { turnCount: 0 };

  if (!userQuery) {
    const emptyMsg = getWelcomeMessage(replyLanguage);
    return {
      action: 'chat',
      replyLanguage,
      userQuery: '',
      appliedSearchQuery: '',
      matchedProducts: [],
      recommendedReasons: {},
      totalMatchCount: 0,
      isAlternativeRecommendation: false,
      detectedTone,
      updatedMemory: prevMemory,
      spokenReply: emptyMsg,
      displayReply: emptyMsg,
    };
  }

  // 1. Check casual greetings & polite small talk first
  const convIntent = detectConversationalIntent(userQuery, replyLanguage);
  if (convIntent.matched && convIntent.reply) {
    return {
      action: 'chat',
      replyLanguage,
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: [],
      recommendedReasons: {},
      totalMatchCount: 0,
      isAlternativeRecommendation: false,
      detectedTone,
      updatedMemory: { ...prevMemory, turnCount: prevMemory.turnCount + 1 },
      spokenReply: convIntent.reply,
      displayReply: convIntent.reply,
    };
  }

  const effectiveInput = convIntent.remainderAfterGreeting || userQuery;

  // Normalize digits, built-in multilingual terms, AND learned regional Banglish/Hinglish synonyms
  let translated = normalizeBengaliHindiDigits(effectiveInput);
  for (const [pattern, replacement] of MULTILINGUAL_TERM_MAP) {
    translated = translated.replace(pattern, ` ${replacement} `);
  }
  translated = applyLearnedAndRegionalSynonyms(translated, learningProfile);
  const lowerTranslated = translated.replace(/\s+/g, ' ').trim().toLowerCase();

  // 2. Check store intent & live-catalog Website Knowledge Base
  const faqMatch = buildFaqResponse(
    `${effectiveInput.toLowerCase()} ${lowerTranslated}`,
    replyLanguage,
    catalogItems,
    detectedTone
  );
  if (faqMatch && faqMatch.action !== 'offers') {
    const nextMemory: GgConversationMemory =
      faqMatch.action === 'reset'
        ? { turnCount: prevMemory.turnCount + 1 }
        : { ...prevMemory, lastAction: faqMatch.action, turnCount: prevMemory.turnCount + 1 };
    recordGgAiLearnedInteraction({
      rawQuery: effectiveInput,
      language: replyLanguage,
      action: faqMatch.action,
      matchedTokensCount: 0,
    });
    return {
      action: faqMatch.action,
      replyLanguage,
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: [],
      recommendedReasons: {},
      totalMatchCount: 0,
      isAlternativeRecommendation: false,
      detectedTone,
      updatedMemory: nextMemory,
      spokenReply: faqMatch.spokenReply,
      displayReply: faqMatch.displayReply,
    };
  }

  // 2B. Screen-Aware Inquiry ("what am I looking at?", "how is this product?", "এটা কেমন?")
  const asksAboutScreen =
    /\b(this product|this item|on screen|on my screen|what am i looking|looking at|viewing right now|currently viewing|how is this|about this one|tell me about this|worth buying this)\b/i.test(
      effectiveInput
    ) ||
    /(?:এটা|এইটা|এই প্রো?ডাক্ট|এই জিনিস|এখন যা|স্ক্রিন).*(?:কেমন|ভালো|দাম|সম্পর্কে|দেখছি)|(?:यह कैसा|यह कैसी|यह प्रोडक्ट|इसकी कीमत|स्क्रीन पर)/i.test(
      effectiveInput
    );

  if (asksAboutScreen && screenContext) {
    const catalogById = new Map<string, T>(catalogItems.map((it) => [it.id, it]));
    const viewed = screenContext.viewingProduct;
    if (viewed) {
      const matchedCatalogItem = catalogById.get(viewed.id);
      const priceText = isBangladesh
        ? formatBdt(convertInrToBdt(viewed.price, bdtRate))
        : formatCurrency(viewed.price, currencySymbol);
      const stockOk = viewed.stockQty === undefined || viewed.stockQty > 0;
      const sizeText = viewed.size ? ` (Size: ${viewed.size})` : '';
      const reply =
        replyLanguage === 'bn-IN'
          ? `আপনি এখন "${viewed.name}" দেখছেন (${priceText})${sizeText} — দারুণ বাছাই! ${stockOk ? 'এটি এখন স্টকে আছে' : 'এটি এখন স্টকে শেষ হয়েছে, চাইলে বিকল্প দেখাতে পারি'}। আমাদের প্রডাক্ট অনেক ভালো, আপনি বিশ্বাস করতে পারবেন, সাথে ৮ দিনের সহজ এক্সচেঞ্জও আছে। এই রঙটা কি পছন্দ হয়েছে, নাকি অন্য শেড দেখাব?`
          : replyLanguage === 'hi-IN'
          ? `आप अभी "${viewed.name}" देख रहे हैं (${priceText})${sizeText} — क्या शानदार पसंद है! ${stockOk ? 'यह अभी स्टॉक में है' : 'यह अभी स्टॉक में खत्म हो गया है, पर मैं ऐसे ही दूसरे पीस दिखा सकती हूँ'}। हमारे प्रोडक्ट्स बहुत अच्छे हैं, आप पूरा भरोसा कर सकते हैं और 8-दिन का एक्सचेंज भी मिलता है। क्या यह आपको पसंद आया?`
          : `Ooh, great eye! You're looking at "${viewed.name}" at ${priceText}${sizeText} in ${viewed.category}. ${stockOk ? "It's in stock right now" : 'This one just sold out, though I can show close matches'} — and honestly our quality is super reliable with an 8-day photo exchange. Tempted to grab it, or want to compare a few more?`;
      return {
        action: 'chat',
        replyLanguage,
        userQuery,
        appliedSearchQuery: '',
        matchedProducts: matchedCatalogItem && isItemInStock(matchedCatalogItem) ? [matchedCatalogItem] : [],
        recommendedReasons: matchedCatalogItem ? { [matchedCatalogItem.id]: 'Currently on your screen' } : {},
        totalMatchCount: matchedCatalogItem ? 1 : 0,
        isAlternativeRecommendation: false,
        detectedCategory: viewed.category,
        detectedTone,
        updatedMemory: {
          ...prevMemory,
          category: viewed.category,
          turnCount: prevMemory.turnCount + 1,
        },
        spokenReply: reply,
        displayReply: reply,
      };
    }

    const visibleList = (screenContext.visibleProducts || [])
      .map((vp) => catalogById.get(vp.id))
      .filter((it): it is T => Boolean(it && isItemInStock(it)))
      .slice(0, 4);
    if (visibleList.length > 0 || (screenContext.activeCategory && screenContext.activeCategory !== 'ALL')) {
      const topVis = visibleList[0];
      const visPrice = topVis
        ? isBangladesh
          ? formatBdt(convertInrToBdt(topVis.price, bdtRate))
          : formatCurrency(topVis.price, currencySymbol)
        : '';
      const areaLabel =
        screenContext.searchQuery?.trim() ||
        (screenContext.activeCategory && screenContext.activeCategory !== 'ALL'
          ? screenContext.activeCategory
          : 'Glamour Galleria collection');
      const reply =
        replyLanguage === 'bn-IN'
          ? `আপনার স্ক্রিনে এখন ${areaLabel} দেখা যাচ্ছে${topVis ? ` — সামনে থাকা "${topVis.name}" (${visPrice}) কিন্তু বেশ ফ্যাশনেবল!` : '!'} আমাদের প্রডাক্ট অনেক ভালো, আপনি বিশ্বাস করতে পারবেন। এর মধ্যে কোনটা খুলে দেখব, নাকি বাজেট অনুযায়ী সাজিয়ে দেব?`
          : replyLanguage === 'hi-IN'
          ? `आपकी स्क्रीन पर अभी ${areaLabel} खुला हुआ है${topVis ? ` — "${topVis.name}" (${visPrice}) सच में बहुत प्यारा पीस है!` : '!'} हमारे प्रोडक्ट्स बहुत बढ़िया हैं, आप बेफिक्र भरोसा कर सकते हैं। बताइए इनमें से कौन सा दिखाऊँ या बजट के हिसाब से छाँट दूँ?`
          : `You're browsing ${areaLabel} right now${topVis ? ` — I spot "${topVis.name}" (${visPrice}) on your screen, which looks super chic!` : '!'} Our products are great quality you can truly trust. Want me to filter these by budget, color, or open one up?`;
      const visReasons: Record<string, string> = {};
      visibleList.forEach((it) => {
        visReasons[it.id] = 'Visible on your screen';
      });
      return {
        action: 'chat',
        replyLanguage,
        userQuery,
        appliedSearchQuery: '',
        matchedProducts: visibleList,
        recommendedReasons: visReasons,
        totalMatchCount: visibleList.length,
        isAlternativeRecommendation: false,
        detectedCategory:
          screenContext.activeCategory && screenContext.activeCategory !== 'ALL'
            ? screenContext.activeCategory
            : undefined,
        detectedTone,
        updatedMemory: {
          ...prevMemory,
          turnCount: prevMemory.turnCount + 1,
        },
        spokenReply: reply,
        displayReply: reply,
      };
    }
  }

  // 2C. Direct General Knowledge / Educational Questions without explicit shopping intent (offline fallback)
  const hasExplicitShoppingIntent =
    /\b(price|cost|rs|rupees|inr|bdt|taka|buy|purchase|order|shop|store|collection|discount|offer|stock|available|size|delivery|exchange|wishlist|cart|saree|kurti|lehenga|lipstick|perfume|earring|bangles|handbag|heels|shoes)\b/i.test(
      `${effectiveInput} ${lowerTranslated}`
    ) ||
    /(দাম|টাকা|কিন|অর্ডার|কালেকশন|স্টক|দোকান|শাড়ি|শাড়ি|কুর্তি|জামা|জমা|खरीद|दाम|कीमत|कलेक्शन|ऑर्डर|स्टॉक|साइज|साड़ी|कुर्ती)/i.test(
      effectiveInput
    );

  const looksEducationalOrGeneralPrompt =
    /\b(what is|who is|who was|who invented|who discovered|why is|why are|why does|why do|how does|how do|explain|history of|capital of|difference between|meaning of|science of|recipe for|benefits of|tell me a joke|fun fact)\b/i.test(
      effectiveInput
    ) ||
    /(?:কীভাবে|কিভাবে|কেন\s|কাকে বলে|ইতিহাস|বিজ্ঞান|কী\?|क्या है|कैसे काम|क्यों\s|इतिहास|विज्ञान|किसने बनाया|किसने खोजा)/i.test(
      effectiveInput
    );

  if (looksEducationalOrGeneralPrompt && !hasExplicitShoppingIntent) {
    const generalReply =
      replyLanguage === 'bn-IN'
        ? 'চমৎকার প্রশ্ন! আপনার সাধারণ জ্ঞান, বিজ্ঞান, ইতিহাস বা দৈনন্দিন যেকোনো প্রশ্নের পূর্ণ উত্তর দিতে আমি প্রস্তুত।\n\n• এই মুহূর্তে অফলাইন মোডে আছি, তবে আপনি জিজ্ঞাসা করা যেকোনো বিষয়ের মূল তথ্য নিয়ে আমার সাথে কথা চালিয়ে যেতে পারেন।\n• এছাড়া স্টোরের যেকোনো কালেকশন, দাম বা অফার দেখতে চাইলে সেটাও বলতে পারেন—আমি কি কোনো নির্দিষ্ট বিষয় বা প্রোডাক্ট নিয়ে সাহায্য করব?'
        : replyLanguage === 'hi-IN'
        ? 'बहुत अच्छा सवाल पूछा है! मैं सामान्य ज्ञान, विज्ञान, इतिहास या रोज़मर्रा के किसी भी विषय पर आपकी मदद करने के लिए तैयार हूँ।\n\n• अभी ऑफ़लाइन मोड सक्रिय है, लेकिन आप किसी भी विषय पर बात जारी रख सकते हैं।\n• अगर आप Glamour Galleria के कलेक्शन, कीमत या ऑर्डर के बारे में जानना चाहें, तो बस पूछिए—बताइए अभी किस विषय में मदद करूँ?'
        : 'Great question! I am here to help with science, history, general knowledge, everyday advice, as well as Glamour Galleria shopping.\n\n• Live AI general answering is currently in offline fallback mode, so detailed encyclopedic lookups need an active Gemini server connection.\n• Meanwhile, ask me anything about store collections, delivery, returns, or product deals—what would you like to explore?';

    return {
      action: 'chat',
      replyLanguage,
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: [],
      recommendedReasons: {},
      totalMatchCount: 0,
      isAlternativeRecommendation: false,
      detectedTone,
      updatedMemory: {
        ...prevMemory,
        lastAction: 'chat',
        turnCount: prevMemory.turnCount + 1,
      },
      spokenReply: formatSpokenTextFromDisplay(generalReply),
      displayReply: generalReply,
    };
  }

  const rawPrice = extractPriceConstraint(lowerTranslated);
  let priceRangeFilter = rawPrice.priceRangeFilter;
  let maxPrice = rawPrice.maxPrice;
  let minPrice = rawPrice.minPrice;

  const rawSize = extractSizeConstraint(lowerTranslated);
  const rawColor = extractColorConstraint(lowerTranslated);

  let rawGender: GgGenderFilter | undefined;
  if (/\b(women|woman|womens|ladies|girl|girls)\b/i.test(lowerTranslated)) {
    rawGender = 'women';
  } else if (/\b(men|man|mens|gents|boy|boys)\b/i.test(lowerTranslated)) {
    rawGender = 'men';
  } else if (/\b(unisex|both)\b/i.test(lowerTranslated)) {
    rawGender = 'unisex';
  }

  const rawDetectedCategory = detectCategoryFromTerms(lowerTranslated);

  const rawCleanTokens = lowerTranslated
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_FILLER_WORDS.has(t))
    .filter((t) => !(maxPrice && t === String(maxPrice)))
    .filter((t) => !(minPrice && t === String(minPrice)))
    .filter((t) => !(rawSize && t.toUpperCase() === rawSize));

  const hasExplicitRefinementPhrase =
    /\b(among these|from these|out of these|within these|in those|which one|which of these|any cheaper|cheaper one|lower price|less than that|more like)\b/i.test(
      lowerTranslated
    ) ||
    /(এগুলোর মধ্যে|ওগুলোর মধ্যে|এর মধ্যে|এদের মধ্যে|সবচেয়ে কম দামে|কম দামে কোনটা|ইনমে সে|इनमें से|उनमें से|इससे सस्ता)/i.test(
      `${effectiveInput} ${lowerTranslated}`
    );

  const isCheaperFollowUp =
    /\b(cheaper|cheapest|lower price|low price|kom dame|sosta)\b/i.test(lowerTranslated) ||
    /(কম দাম|সস্তা|কম টাকা|कम दाम|सस्ता)/i.test(effectiveInput);

  const hasPreviousContext = Boolean(
    prevMemory.category || prevMemory.color || prevMemory.gender
  );

  // Follow-up triggers when user keeps the previous item/category context and refines price, size, color, or gender
  const isFollowUpRefinement = Boolean(
    hasPreviousContext &&
      !rawDetectedCategory &&
      (hasExplicitRefinementPhrase ||
        ((maxPrice !== undefined ||
          minPrice !== undefined ||
          rawSize !== undefined ||
          rawColor !== undefined ||
          rawGender !== undefined ||
          isCheaperFollowUp) &&
          rawCleanTokens.length <= 2))
  );

  const detectedCategory =
    rawDetectedCategory || (isFollowUpRefinement ? prevMemory.category : undefined);
  const detectedColor =
    rawColor || (isFollowUpRefinement && !rawDetectedCategory ? prevMemory.color : undefined);
  const detectedSize =
    rawSize || (isFollowUpRefinement && !rawDetectedCategory ? prevMemory.size : undefined);
  const detectedGender =
    rawGender || (isFollowUpRefinement && !rawDetectedCategory ? prevMemory.gender : undefined);

  if (isFollowUpRefinement && maxPrice === undefined && minPrice === undefined) {
    if (!isCheaperFollowUp && prevMemory.maxPrice !== undefined) {
      maxPrice = prevMemory.maxPrice;
      priceRangeFilter = prevMemory.priceRange;
    }
  }

  const combinedTokens = [...rawCleanTokens];
  if (isFollowUpRefinement && detectedColor && !combinedTokens.includes(detectedColor)) {
    combinedTokens.push(detectedColor);
  }
  if (
    isFollowUpRefinement &&
    detectedCategory &&
    combinedTokens.length === 0
  ) {
    combinedTokens.push(detectedCategory.toLowerCase());
  }

  const uniqueTokens = Array.from(new Set(combinedTokens));
  const appliedSearchQuery = uniqueTokens.join(' ').trim();

  const genericCategoryTokens = new Set<string>();
  if (detectedCategory) {
    detectedCategory
      .toLowerCase()
      .split(/[\s&/]+/)
      .filter((w) => w.length >= 2)
      .forEach((w) => {
        genericCategoryTokens.add(w);
        if (!w.endsWith('s')) genericCategoryTokens.add(`${w}s`);
      });
  }
  const genderStopTokens = new Set([
    'women', 'woman', 'womens', 'ladies', 'girl', 'girls',
    'men', 'man', 'mens', 'gents', 'boy', 'boys', 'unisex', 'both',
  ]);
  const specificTokens = uniqueTokens.filter(
    (t) => !genericCategoryTokens.has(t) && !genderStopTokens.has(t)
  );

  const inStockCatalog = catalogItems.filter(isItemInStock);
  const outOfStockCatalog = catalogItems.filter((it) => !isItemInStock(it));

  // Handle discounted/offers catalog query
  if (faqMatch?.action === 'offers') {
    const discounted = inStockCatalog
      .filter(
        (it) =>
          it.originalPrice &&
          it.originalPrice > it.price &&
          (!maxPrice || it.price <= maxPrice) &&
          (!minPrice || it.price >= minPrice)
      )
      .sort((a, b) => {
        const discB = b.originalPrice
          ? (b.originalPrice - b.price) / b.originalPrice
          : 0;
        const discA = a.originalPrice
          ? (a.originalPrice - a.price) / a.originalPrice
          : 0;
        return discB - discA;
      });
    const topDeals = discounted.slice(0, 6);
    const reasons: Record<string, string> = {};
    topDeals.forEach((it) => {
      reasons[it.id] = buildPersuasiveReason(it, {});
    });

    const spokenReply =
      topDeals.length > 0
        ? replyLanguage === 'hi-IN'
          ? `हमें ${discounted.length} शानदार डिस्काउंट प्रोडक्ट मिले हैं! जैसे ${topDeals[0].name} — अभी बचत के साथ स्टॉक में उपलब्ध है।`
          : replyLanguage === 'bn-IN'
          ? `আপনার জন্য ${discounted.length}টি দারুণ ডিসকাউন্ট প্রোডাক্ট পাওয়া গেছে! যেমন ${topDeals[0].name} — এখনই স্টকে রয়েছে।`
          : `Great timing! I found ${discounted.length} in-stock deals on discount right now, starting with ${topDeals[0].name}.`
        : faqMatch.spokenReply;

    recordGgAiLearnedInteraction({
      rawQuery: effectiveInput,
      language: replyLanguage,
      detectedCategory,
      detectedPriceRange: priceRangeFilter,
      action: 'offers',
      matchedTokensCount: topDeals.length,
    });

    return {
      action: 'offers',
      replyLanguage,
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: topDeals,
      recommendedReasons: reasons,
      totalMatchCount: discounted.length,
      isAlternativeRecommendation: false,
      detectedPriceRange: priceRangeFilter,
      detectedTone,
      maxPrice,
      updatedMemory: {
        ...prevMemory,
        lastAction: 'offers',
        maxPrice,
        priceRange: priceRangeFilter,
        turnCount: prevMemory.turnCount + 1,
      },
      spokenReply,
      displayReply: spokenReply,
    };
  }

  // 3. Score both IN-STOCK and OUT-OF-STOCK products cleanly
  const scoreList = (pool: T[], ignorePrice = false, ignoreSize = false) => {
    const scored: Array<{
      item: T;
      score: number;
      specificHits: number;
      fullMatch: boolean;
    }> = [];
    for (const item of pool) {
      if (!ignorePrice) {
        if (maxPrice !== undefined && item.price > maxPrice) continue;
        if (minPrice !== undefined && item.price < minPrice) continue;
      }

      if (detectedGender && detectedGender !== 'ALL') {
        const aud = inferProductAudience(item);
        if (detectedGender === 'men' && aud === 'Women') continue;
        if (detectedGender === 'women' && aud === 'Men') continue;
      }

      let score = 0;
      let matchedQuery = false;
      let fullMatch = false;

      if (appliedSearchQuery) {
        const searchRes = scoreProductSearchMatch(item, appliedSearchQuery);
        if (searchRes.matched) {
          score += searchRes.score;
          matchedQuery = true;
          fullMatch = true;
        } else if (uniqueTokens.length > 1) {
          let tokenHits = 0;
          for (const tok of uniqueTokens) {
            const r = scoreProductSearchMatch(item, tok);
            if (r.matched && !r.fuzzyUsed) {
              tokenHits += 1;
              score += Math.round(r.score * 0.45);
            }
          }
          if (tokenHits > 0) matchedQuery = true;
        }
      }

      let specificHits = 0;
      for (const specTok of specificTokens) {
        const specRes = scoreProductSearchMatch(item, specTok);
        if (specRes.matched && !specRes.fuzzyUsed && specRes.score >= 60) {
          specificHits += 1;
          score += 55;
        }
      }

      if (detectedCategory && item.category === detectedCategory) {
        score += 240;
        matchedQuery = true;
      }

      if (detectedSize) {
        const sizeStr = String(item.size || '').toUpperCase().trim();
        const sizeTokens = sizeStr.split(/[\s,/|-]+/).filter(Boolean);
        const hasRequestedSize =
          sizeTokens.includes(detectedSize) || sizeTokens.includes('FREE');
        if (hasRequestedSize) {
          score += 90;
        } else if (!ignoreSize && sizeTokens.length > 0) {
          continue;
        }
      }

      if (
        !appliedSearchQuery &&
        !detectedCategory &&
        (maxPrice !== undefined || minPrice !== undefined || detectedGender)
      ) {
        matchedQuery = true;
        score += 100 + (item.highlighted ? 30 : 0);
      }

      if (matchedQuery && score > 0) {
        if (item.highlighted) score += 25;
        if (item.isGold) score += 10;
        if (item.originalPrice && item.originalPrice > item.price) score += 12;
        const learnedCatWeight = Number(learningProfile.categoryAffinity[item.category] || 0);
        if (learnedCatWeight > 0) {
          score += Math.min(28, learnedCatWeight * 4);
        }
        if (isCheaperFollowUp || detectedTone === 'price_sensitive') {
          score += Math.max(0, Math.round(40 - item.price / 80));
        }
        scored.push({ item, score, specificHits, fullMatch });
      }
    }
    scored.sort((a, b) => {
      if (b.specificHits !== a.specificHits) return b.specificHits - a.specificHits;
      if (isCheaperFollowUp && a.item.price !== b.item.price) {
        return a.item.price - b.item.price;
      }
      return b.score - a.score;
    });
    return scored;
  };

  const primaryInStock = scoreList(inStockCatalog);
  const outOfStockMatches = scoreList(outOfStockCatalog);

  const topIn = primaryInStock[0];
  const topOos = outOfStockMatches[0];

  // Detect if an out-of-stock catalog item is a significantly closer match to what user specifically requested,
  // OR if user named specific color/style/material attributes that ZERO in-stock items actually match.
  const oosIsCloserExactMatch = Boolean(
    topOos &&
      (!topIn ||
        (topOos.specificHits > topIn.specificHits &&
          (topOos.fullMatch || topOos.score >= topIn.score + 40)) ||
        (topOos.fullMatch && !topIn.fullMatch && topOos.specificHits >= topIn.specificHits))
  );
  const specificAttributesUnmatchedInStock = Boolean(
    specificTokens.length > 0 && topIn && topIn.specificHits === 0
  );

  if (primaryInStock.length > 0 && !oosIsCloserExactMatch && !specificAttributesUnmatchedInStock) {
    const matchedProducts = primaryInStock.slice(0, 6).map((s) => s.item);
    const reasons: Record<string, string> = {};
    matchedProducts.forEach((it) => {
      reasons[it.id] = buildPersuasiveReason(it, {
        detectedCategory,
        detectedSize,
        isAlternative: false,
      });
    });

    const topItem = matchedProducts[0];
    const resolvedCategory = detectedCategory || topItem.category;
    const priceLabel = isBangladesh
      ? formatBdt(convertInrToBdt(topItem.price, bdtRate))
      : formatCurrency(topItem.price, currencySymbol);
    const discountNote =
      topItem.originalPrice && topItem.originalPrice > topItem.price
        ? ` (${Math.round(((topItem.originalPrice - topItem.price) / topItem.originalPrice) * 100)}% off)`
        : '';

    const needsFollowUpNudge =
      maxPrice === undefined && !detectedColor && !detectedSize && primaryInStock.length > 2;
    const customLangPhrase = getMultiLangFallbackPhrase(replyLanguage);
    let spokenReply = '';
    if (customLangPhrase) {
      spokenReply = customLangPhrase.found(
        primaryInStock.length,
        topItem.name,
        `${priceLabel}${discountNote}`
      );
    } else if (replyLanguage === 'hi-IN') {
      spokenReply = `ये देखिए, आपके लिए ${primaryInStock.length} शानदार इन-स्टॉक पीस लाए हैं! खासकर ${topItem.name} (${priceLabel}${discountNote}) क्वालिटी और फिट में बहुत पसंद किया जा रहा है, साथ में 8-दिन का आसान एक्सचेंज भी है।${
        needsFollowUpNudge ? ' बताइए, किस मौके के लिए देख रहे हैं या आपका बजट कितना है?' : ''
      }`;
    } else if (replyLanguage === 'bn-IN') {
      spokenReply = `দেখুন তো আমাদের এই কালেকশনটি! আপনার জন্য ${primaryInStock.length}টি দারুণ স্টকে থাকা ডিজাইন রেখেছি — ${topItem.name} (${priceLabel}${discountNote}) এখন খুব ভালো চলছে, সাথে থাকছে ৮ দিনের সহজ এক্সচেঞ্জ সুবিধা।${
        needsFollowUpNudge ? ' আপনি কি কোনো বিশেষ অনুষ্ঠানের জন্য খুঁজছেন, না কি নির্দিষ্ট কোনো রঙ বা বাজেট আছে?' : ''
      }`;
    } else if (replyLanguage === 'en-IN') {
      spokenReply = `Take a look at these ${primaryInStock.length} in-stock beauties! ${topItem.name} at ${priceLabel}${discountNote} is a huge customer favorite right now and comes with our 8-day easy exchange.${
        needsFollowUpNudge ? ' Are you shopping for a special occasion, or do you have a preferred color, size, or INR budget?' : ''
      }`;
    } else {
      spokenReply = `${getWelcomeMessage(replyLanguage)} ${topItem.name} (${priceLabel}${discountNote})`;
    }

    const humanReply = applyToneToProductReply(
      spokenReply,
      detectedTone,
      replyLanguage,
      isFollowUpRefinement
    );

    const unrecognizedTokens = uniqueTokens.filter((t) => {
      const m = scoreProductSearchMatch(topItem, t);
      return !m.matched;
    });
    recordGgAiLearnedInteraction({
      rawQuery: effectiveInput,
      language: replyLanguage,
      detectedCategory: resolvedCategory,
      detectedPriceRange: priceRangeFilter,
      action: 'search',
      matchedTokensCount: matchedProducts.length,
      unrecognizedTokens,
    });

    const lowestMatchedPrice = Math.min(...matchedProducts.map((m) => Number(m.price) || Infinity));

    return {
      action: 'search',
      replyLanguage,
      userQuery,
      appliedSearchQuery: appliedSearchQuery || resolvedCategory || '',
      matchedProducts,
      recommendedReasons: reasons,
      totalMatchCount: primaryInStock.length,
      isAlternativeRecommendation: false,
      detectedCategory: resolvedCategory,
      detectedGender,
      detectedPriceRange: priceRangeFilter,
      detectedSize,
      detectedColor,
      detectedTone,
      maxPrice,
      updatedMemory: {
        category: resolvedCategory,
        gender: detectedGender,
        color: detectedColor,
        size: detectedSize,
        maxPrice,
        minPrice,
        priceRange: priceRangeFilter,
        lastMatchedProductIds: matchedProducts.map((m) => m.id),
        lastLowestMatchedPrice: Number.isFinite(lowestMatchedPrice) ? lowestMatchedPrice : undefined,
        lastAction: 'search',
        turnCount: prevMemory.turnCount + 1,
      },
      spokenReply: humanReply,
      displayReply: humanReply,
    };
  }

  // 4. General Knowledge & Playful Banter check before Out-of-Stock pivot
  const looksLikeShoppingQuery =
    Boolean(
      detectedCategory ||
        detectedColor ||
        detectedSize ||
        maxPrice !== undefined ||
        minPrice !== undefined ||
        detectedGender ||
        isFollowUpRefinement ||
        outOfStockMatches.length > 0
    ) ||
    /\b(price|cost|rs|rupees|inr|bdt|taka|buy|purchase|order|shop|discount|offer|stock|available|size|color|colour|product|products|collection|wear|dress|outfit)\b/i.test(
      `${effectiveInput} ${lowerTranslated}`
    ) ||
    /(দাম|টাকা|কিন|অর্ডার|কালেকশন|স্টক|প্রো?ডাক্ট|পোশাক|जमा|खरीद|दाम|कीमत|कलेक्शन|ऑर्डर|स्टॉक|प्रोडक्ट|रंग|साइज)/i.test(
      effectiveInput
    );

  if (primaryInStock.length === 0 && outOfStockMatches.length === 0 && !looksLikeShoppingQuery) {
    const lowerGen = effectiveInput.toLowerCase();
    const asksDateTime =
      /\b(what day|what time|today's date|what date|which day)\b/i.test(lowerGen) ||
      /(আজ ক[িী] বার|কয়টা বাজে|আজকে কত তারিখ|आज क्या दिन|कितने बजे|आज तारीख)/i.test(effectiveInput);
    const asksJokeOrFun =
      /\b(joke|funny|laugh|bored|bore|entertain|story|poem)\b/i.test(lowerGen) ||
      /(জোক|মজা|গল্প|হাসির|বোর লাগছে|जोक|चुटकुला|मज़ाक|बोर हो)/i.test(effectiveInput);
    const nowLocal = new Date();
    const dayStr = nowLocal.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    const timeStr = nowLocal.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    let generalReply = '';
    if (asksDateTime) {
      generalReply =
        replyLanguage === 'bn-IN'
          ? `এখন সময় ${timeStr}, আর আজ ${dayStr}! দারুণ একটা দিন চলছে — তা এই সুন্দর দিনে নিজের জন্য ছোট্ট কোনো ট্রিট বা গিফটের কথা ভাবছেন নাকি?`
          : replyLanguage === 'hi-IN'
          ? `अभी ${timeStr} बज रहे हैं और आज ${dayStr} है! सच में बड़ा प्यारा दिन है — बताइए आज अपने आप को कुछ स्टाइलिश गिफ्ट करने का इरादा है क्या?`
          : `Right now it's ${timeStr} on ${dayStr}! Sounds like a fabulous day to treat yourself, doesn't it — what's keeping you busy today?`;
    } else if (asksJokeOrFun) {
      generalReply =
        replyLanguage === 'bn-IN'
          ? 'আরে বাহ, শপিংয়ের সাথে একটু মজা না হলে জমে নাকি! আমার কাছে সব সমস্যার একটাই সমাধান — মন খারাপ থাকলে সুন্দর একটা নতুন সাজগোজ আর ভালো প্রোডাক্ট। তা বলুন তো, আজ আপনার মন ভালো করতে কী দেখাব?'
          : replyLanguage === 'hi-IN'
          ? 'अरे वाह, बातों में थोड़ी मस्ती तो होनी ही चाहिए! वैसे सच कहूँ तो मेरा फंडा साफ है — मूड फ्रेश करने का बेस्ट तरीका है बढ़िया गपशप और थोड़ा सा स्टाइलिश शॉपिंग! बताइए आज किस बात ने आपको चौंकाया?'
          : "Haha, I love a good break from serious talk! You know my golden rule — good banter and a cute new outfit can fix almost any mood. Tell me, what's got you smiling or curious today?";
    } else {
      generalReply =
        replyLanguage === 'bn-IN'
          ? 'দারুণ প্রশ্ন করেছেন তো! আমি সবসময় আড্ডা আর সাধারণ গল্পে এক পায়ে খাঁড়া — তবে সত্যি বলতে, আমাদের Glamour Galleria-র প্রডাক্টও কিন্তু অনেক ভালো, আপনি চোখ বন্ধ করে বিশ্বাস করতে পারবেন। তা এই ব্যাপারে আপনার নিজের মতামত কী, বলুন তো?'
          : replyLanguage === 'hi-IN'
          ? 'वाह, क्या मज़ेदार बात छेड़ी है आपने! मैं गपशप और हर सवाल में हमेशा तैयार रहती हूँ — और वैसे हमारे प्रोडक्ट्स भी बहुत बढ़िया हैं, आप बेफिक्र भरोसा कर सकते हैं। बताइए, इसके अलावा आज दिन कैसा बीत रहा है?'
          : "Ooh, what an interesting question! I'm always up for a fun chat on anything under the sun — and between us, our products at Glamour Galleria are genuinely awesome quality you can trust too! What's on your mind next?";
    }

    return {
      action: 'chat',
      replyLanguage,
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: [],
      recommendedReasons: {},
      totalMatchCount: 0,
      isAlternativeRecommendation: false,
      detectedTone,
      updatedMemory: {
        ...prevMemory,
        lastAction: 'chat',
        turnCount: prevMemory.turnCount + 1,
      },
      spokenReply: generalReply,
      displayReply: generalReply,
    };
  }

  // 5. Exact item is OUT OF STOCK or requested attributes are currently unavailable
  const oosActuallyMatchedRequest = Boolean(
    topOos && (specificTokens.length === 0 || topOos.specificHits > 0)
  );
  const outOfStockItemName =
    oosActuallyMatchedRequest &&
    (oosIsCloserExactMatch || primaryInStock.length === 0)
      ? topOos?.item.name
      : undefined;

  // Optional external AI responder hook if configured
  if (externalResponder) {
    try {
      const ext = await externalResponder({
        query: userQuery,
        language: replyLanguage,
        catalogCount: inStockCatalog.length,
      });
      if (ext?.reply) {
        return {
          action: 'alternatives',
          replyLanguage,
          userQuery,
          appliedSearchQuery: ext.searchTerms || appliedSearchQuery,
          matchedProducts: [],
          recommendedReasons: {},
          totalMatchCount: 0,
          isAlternativeRecommendation: true,
          outOfStockItemName,
          detectedCategory,
          detectedGender,
          detectedPriceRange: priceRangeFilter,
          detectedSize,
          maxPrice,
          spokenReply: ext.reply,
          displayReply: ext.reply,
        };
      }
    } catch {
      // fall through gracefully to local persuasive recommendations
    }
  }

  // 5. Build smart, closely matched IN-STOCK alternatives cleanly!
  const altPool = new Map<string, { item: T; score: number }>();
  const addAltCandidate = (item: T, score: number) => {
    const existing = altPool.get(item.id);
    if (!existing || score > existing.score) {
      altPool.set(item.id, { item, score });
    }
  };

  // Seed same-category / partial in-stock matches highest when a specific variant was OOS or unmatched
  for (const s of primaryInStock.slice(0, 6)) {
    addAltCandidate(s.item, s.score + 360);
  }

  // Tier A: Relax price or size within same query tokens / category
  if (maxPrice !== undefined || minPrice !== undefined || detectedSize) {
    const relaxedPriceSize = scoreList(inStockCatalog, true, true);
    for (const s of relaxedPriceSize.slice(0, 6)) {
      addAltCandidate(s.item, s.score + 300);
    }
  }

  // Tier B: Out-of-stock item category or detected category -> in-stock items in same or related categories
  const targetCat = outOfStockMatches[0]?.item.category || detectedCategory;
  if (targetCat) {
    const relatedCats = RELATED_CATEGORY_GROUPS[targetCat] || [];
    for (const item of inStockCatalog) {
      if (
        detectedGender &&
        detectedGender !== 'ALL' &&
        ((detectedGender === 'men' && inferProductAudience(item) === 'Women') ||
          (detectedGender === 'women' && inferProductAudience(item) === 'Men'))
      ) {
        continue;
      }
      if (item.category === targetCat) {
        let bonus = 260;
        if (item.highlighted) bonus += 40;
        if (item.originalPrice && item.originalPrice > item.price) bonus += 30;
        if (maxPrice && item.price <= maxPrice * 1.35) bonus += 45;
        addAltCandidate(item, bonus);
      } else if (relatedCats.includes(item.category)) {
        let bonus = 170;
        if (item.highlighted) bonus += 30;
        if (maxPrice && item.price <= maxPrice * 1.35) bonus += 35;
        addAltCandidate(item, bonus);
      }
    }
  }

  // Tier C: Partial single-token match (color/fabric/style) across in-stock catalog
  for (const tok of uniqueTokens) {
    for (const item of inStockCatalog) {
      const m = scoreProductSearchMatch(item, tok);
      if (m.matched && !m.fuzzyUsed && m.score >= 80) {
        addAltCandidate(item, m.score);
      }
    }
  }

  // Tier D: Best popular/discounted store favorites so user always sees real in-stock picks
  if (altPool.size < 3) {
    const popularPool = [...inStockCatalog].sort((a, b) => {
      const scoreB =
        (b.highlighted ? 50 : 0) +
        (b.originalPrice && b.originalPrice > b.price ? 30 : 0) +
        (Number(b.orderCount) || 0) * 5 +
        (Number(b.wishlistCount) || 0) * 2;
      const scoreA =
        (a.highlighted ? 50 : 0) +
        (a.originalPrice && a.originalPrice > a.price ? 30 : 0) +
        (Number(a.orderCount) || 0) * 5 +
        (Number(a.wishlistCount) || 0) * 2;
      return scoreB - scoreA;
    });
    for (const popItem of popularPool.slice(0, 6)) {
      addAltCandidate(popItem, 40 + (popItem.highlighted ? 20 : 0));
    }
  }

  const rankedAlts = Array.from(altPool.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.item);

  const altReasons: Record<string, string> = {};
  rankedAlts.forEach((it) => {
    altReasons[it.id] = buildPersuasiveReason(it, {
      detectedCategory: targetCat,
      detectedSize,
      isAlternative: true,
    });
  });

  let persuasiveReply = '';
  const leadAlt = rankedAlts[0];
  const leadAltPrice = leadAlt
    ? isBangladesh
      ? formatBdt(convertInrToBdt(leadAlt.price, bdtRate))
      : formatCurrency(leadAlt.price, currencySymbol)
    : '';

  const customAltPhrase = getMultiLangFallbackPhrase(replyLanguage);
  if (outOfStockItemName && leadAlt) {
    if (customAltPhrase) {
      persuasiveReply = customAltPhrase.alternatives(leadAlt.name, leadAltPrice);
    } else if (replyLanguage === 'hi-IN') {
      persuasiveReply = `${outOfStockItemName} वाला डिज़ाइन अभी स्टॉक में खत्म हो गया है, लेकिन ठीक इसी स्टाइल और बजट में ${leadAlt.name} (${leadAltPrice}) अभी बहुत अच्छा चल रहा है — पहनने में बेहद आरामदायक है और 8-दिन के आसान एक्सचेंज के साथ मिलता है। देखिए तो पसंद आता है क्या!`;
    } else if (replyLanguage === 'bn-IN') {
      persuasiveReply = `${outOfStockItemName} ডিজাইনটি এখন স্টকে শেষ হয়ে গেছে, তবে ঠিক এই বাজেট ও স্টাইলে আমাদের ${leadAlt.name} (${leadAltPrice}) কালেকশনটি দারুণ চলছে—দেখুন তো পছন্দ হয় কি না! সাথে ৮ দিনের সহজ এক্সচেঞ্জ সুবিধাও পাবেন।`;
    } else if (replyLanguage === 'en-IN') {
      persuasiveReply = `${outOfStockItemName} just sold out, but we have ${leadAlt.name} at ${leadAltPrice} in the same vibe and budget—customers are loving the finish and comfort, plus it includes our 8-day photo-proof exchange! Take a look below.`;
    } else {
      persuasiveReply = `${leadAlt.name} (${leadAltPrice})`;
    }
  } else if (leadAlt) {
    if (customAltPhrase) {
      persuasiveReply = customAltPhrase.alternatives(leadAlt.name, leadAltPrice);
    } else if (replyLanguage === 'hi-IN') {
      persuasiveReply = `वह ठीक वही डिज़ाइन अभी स्टॉक में खत्म हो गया है, लेकिन इसी बजट और स्टाइल में हमारा नया कलेक्शन ${leadAlt.name} (${leadAltPrice}) अभी बहुत शानदार चल रहा है — देखिए तो पसंद आता है क्या!`;
    } else if (replyLanguage === 'bn-IN') {
      persuasiveReply = `এই ডিজাইনটি এখন স্টকে শেষ হয়ে গেছে, তবে ঠিক এই বাজেট ও স্টাইলে আমাদের এই নতুন কালেকশনটি দারুণ চলছে — যেমন ${leadAlt.name} (${leadAltPrice}), দেখুন তো পছন্দ হয় কি না!`;
    } else if (replyLanguage === 'en-IN') {
      persuasiveReply = `That exact piece just ran out of stock, but this fresh arrival in the same style and budget—${leadAlt.name} (${leadAltPrice})—is a bestseller right now! Have a look below and tell me if you'd like another color or price range.`;
    } else {
      persuasiveReply = `${leadAlt.name} (${leadAltPrice})`;
    }
  } else {
    if (customAltPhrase) {
      persuasiveReply = customAltPhrase.noStock;
    } else if (replyLanguage === 'hi-IN') {
      persuasiveReply = `अभी ठीक वही डिज़ाइन स्टॉक में खत्म हो गया है। बताइए, आप किस रंग, श्रेणी या बजट में देख रहे हैं ताकि मैं दूसरा बढ़िया कलेक्शन दिखा सकूँ?`;
    } else if (replyLanguage === 'bn-IN') {
      persuasiveReply = `এই মুহূর্তে ওই নির্দিষ্ট কালেকশনটি স্টকে শেষ। বলুন তো আপনার পছন্দের রঙ, ক্যাটাগরি বা বাজেট কত—আমি অন্য দারুণ অপশন দেখাচ্ছি!`;
    } else if (replyLanguage === 'en-IN') {
      persuasiveReply = `That exact piece just sold out. Tell me your preferred category, color, or INR budget and I'll bring out fresh in-stock picks for you!`;
    } else {
      persuasiveReply = getWelcomeMessage(replyLanguage);
    }
  }

  recordGgAiLearnedInteraction({
    rawQuery: effectiveInput,
    language: replyLanguage,
    detectedCategory: targetCat,
    detectedPriceRange: priceRangeFilter,
    action: 'alternatives',
    matchedTokensCount: rankedAlts.length,
  });

  const finalAltReply = applyToneToProductReply(
    persuasiveReply,
    detectedTone,
    replyLanguage,
    isFollowUpRefinement
  );

  return {
    action: 'alternatives',
    replyLanguage,
    userQuery,
    appliedSearchQuery: appliedSearchQuery || targetCat || '',
    matchedProducts: rankedAlts,
    recommendedReasons: altReasons,
    totalMatchCount: rankedAlts.length,
    isAlternativeRecommendation: true,
    outOfStockItemName,
    detectedCategory: targetCat,
    detectedGender,
    detectedPriceRange: priceRangeFilter,
    detectedSize,
    detectedColor,
    detectedTone,
    maxPrice,
    updatedMemory: {
      category: targetCat,
      gender: detectedGender,
      color: detectedColor,
      size: detectedSize,
      maxPrice,
      minPrice,
      priceRange: priceRangeFilter,
      lastMatchedProductIds: rankedAlts.map((m) => m.id),
      lastAction: 'alternatives',
      turnCount: prevMemory.turnCount + 1,
    },
    spokenReply: finalAltReply,
    displayReply: finalAltReply,
  };
}
