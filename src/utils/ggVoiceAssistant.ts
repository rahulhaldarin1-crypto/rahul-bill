import {
  ALL_PRESET_PRODUCT_CATEGORIES,
  formatCurrency,
  inferProductAudience,
} from './calculations';
import { convertInrToBdt, formatBdt } from './region';
import { scoreProductSearchMatch, SmartDiscoverableItem } from './smartDiscovery';

export type GgVoiceLanguage = 'en-IN' | 'hi-IN' | 'bn-IN';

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
  maxPrice?: number;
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
  'নমস্কার, glamourgalleria.top-এ আপনাকে স্বাগতম! বলুন কীভাবে সাহায্য করতে পারি?';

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

export function speakAssistantReply(
  text: string,
  lang: GgVoiceLanguage,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): void {
  const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleanText || !supportsBrowserSpeechSynthesis()) {
    options?.onEnd?.();
    return;
  }

  const currentSeq = ++speechSequenceId;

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
        const targetPrefix = lang.split('-')[0].toLowerCase();
        const exactVoice = voices.find(
          (v) => v.lang.toLowerCase() === lang.toLowerCase()
        );
        const prefixVoice =
          exactVoice ||
          voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
        if (prefixVoice) {
          utterance.voice = prefixVoice;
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
  if (lang === 'hi-IN') {
    return 'नमस्ते, glamourgalleria.top में आपका स्वागत है! बताइए, आज मैं आपकी क्या मदद कर सकती हूँ?';
  }
  if (lang === 'bn-IN') {
    return WEBSITE_WELCOME_BENGALI;
  }
  return 'Hello, welcome to glamourgalleria.top! How can I help you today? Ask by voice or text about products, categories, GG PASS, delivery, or our 8-day exchange policy.';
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
  'dikhao', 'dikhaiye', 'chahiye', 'batao', 'karo', 'ke', 'andar', 'tak', 'wala',
  'wali', 'ka', 'ki', 'ko', 'dekhau', 'dekhao', 'chai', 'dao', 'er', 'modhye',
  'niche', 'daam', 'ache', 'achhe', 'ki', 'kono', 'hai', 'kya', 'mil', 'milega',
  'টাকা', 'টাকার', 'মধ্যে', 'নিচে', 'উপরে', 'দেখাও', 'দিন', 'চাই', 'খুঁজে', 'আছে', 'কোনো',
  'दिखाओ', 'दिखाइए', 'चाहिए', 'बताओ', 'के', 'अंदर', 'तक', 'नीचे', 'रुपये', 'वाला', 'वाली', 'है', 'क्या',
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
  rawText: string,
  selectedLang: GgVoiceLanguage
): GgVoiceLanguage {
  if (/[\u0980-\u09FF]/.test(rawText)) return 'bn-IN';
  if (/[\u0900-\u097F]/.test(rawText)) return 'hi-IN';
  if (/\b(nomoshkar|kemon acho|kemon achen|ki ki|ache|koto|daam|dekhao)\b/i.test(rawText)) {
    return 'bn-IN';
  }
  return selectedLang;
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
    [/\b(saree|sarees|banarasi|tant|organza saree)\b/i, 'Saree'],
    [/\b(kurti|kurtis|anarkali|alia cut|naira cut)\b/i, 'Kurti'],
    [/\b(lehenga|bridal|dulhan|wedding ethnic)\b/i, 'Bridal & Ethnic Wear'],
    [/\b(jewellery|jewelry|jhumka|earring|earrings|necklace|bangle|bangles|payel|anklet)\b/i, "Women's Jewellery"],
    [/\b(lipstick|kajal|eyeliner|mascara|foundation|makeup|blush|cosmetic|cosmetics)\b/i, 'Cosmetics & Beauty Products'],
    [/\b(perfume|perfumes|fragrance|attar|mist|deodorant)\b/i, 'Perfumes & Fragrances'],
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

function detectConversationalIntent(
  rawText: string,
  lang: GgVoiceLanguage
): {
  matched: boolean;
  remainderAfterGreeting: string;
  reply?: string;
} {
  const trimmed = rawText.trim();
  const greetingPattern =
    /^(?:hi+|hello+|hey+|helo+|hii+|namaste|namaskar|nomoshkar|salam|assalamu alaikum|good\s+(?:morning|afternoon|evening)|হাই|হ্যালো|নমস্কার|আসসালামু আলাইকুম|সালাম|नमस्ते|हाय|हेलो|प्रणाम)[\s,!?.।]*/i;

  const hasLeadingGreeting = greetingPattern.test(trimmed);
  const remainderAfterGreeting = trimmed.replace(greetingPattern, '').trim();

  // Pure greeting (just "hi", "hello", "হাই", "নমস্কার", "namaste", etc.)
  if (hasLeadingGreeting && remainderAfterGreeting.length === 0) {
    const reply =
      lang === 'hi-IN'
        ? 'नमस्ते, glamourgalleria.top में आपका स्वागत है! बताइए, आज मैं आपकी क्या मदद कर सकती हूँ? आप साड़ी, कुर्ती, ज्वेलरी, जूते, या हमारे स्टोर्स और ऑफ़र्स के बारे में पूछ सकते हैं!'
        : lang === 'bn-IN'
        ? `${WEBSITE_WELCOME_BENGALI} শাড়ি, কুর্তি, গয়না, জুতো, আজকের অফার অথবা আমাদের ওয়েবসাইটের নিয়মাবলী সম্পর্কে জানতে পারেন!`
        : 'Hello, welcome to glamourgalleria.top! How can I help you today? Ask me for sarees, kurtis, jewellery, shoes, today’s offers, GG PASS, or our 8-day exchange policy!';
    return { matched: true, remainderAfterGreeting: '', reply };
  }

  // Polite small-talk ("how are you", "who are you", "thanks", "what can you do", "kemon acho", "kaise ho")
  const lower = trimmed.toLowerCase();
  if (
    /^(?:how are you|how r u|what can you do|who are you|help me|help|thank you|thanks|thx|ok|okay|nice|great|bye|good bye|goodbye|kemon acho|kemon achen|কি খবর|কেমন আছো|কেমন আছেন|ধন্যবাদ|থ্যাংকস|ঠিক আছে|कैसे हो|कैसे हैं|धन्यवाद|शुक्रिया|ठीक है|बाय)[\s,!?.।]*$/i.test(
      lower
    )
  ) {
    if (/thank|thanks|thx|ধন্যবাদ|থ্যাংকস|धन्यवाद|शुक्रिया/i.test(lower)) {
      const reply =
        lang === 'hi-IN'
          ? 'आपका बहुत-बहुत स्वागत है! glamourgalleria.top पर कोई और साड़ी, ड्रेस, या ऑफ़र देखना हो तो बेझिझक बोलें।'
          : lang === 'bn-IN'
          ? 'আপনাকেও অসংখ্য ধন্যবাদ! glamourgalleria.top-এ আর কোনো প্রোডাক্ট বা অফার দেখতে চাইলে নির্দ্বিধায় বলুন।'
          : "You're very welcome! Let me know anytime if you'd like to explore more styles, colors, or deals on glamourgalleria.top.";
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    if (/how are you|how r u|kemon ach|কেমন আছ|कैसे ह/i.test(lower)) {
      const reply =
        lang === 'hi-IN'
          ? 'मैं बिल्कुल बढ़िया हूँ, धन्यवाद! बताइए आज आप glamourgalleria.top पर किस स्टाइल या प्रोडक्ट की तलाश कर रहे हैं?'
          : lang === 'bn-IN'
          ? 'আমি খুব ভালো আছি, ধন্যবাদ! বলুন আজ আপনার জন্য glamourgalleria.top থেকে কোন ধরনের শাড়ি, কুর্তি বা ফ্যাশন আইটেম খুঁজে দেব?'
          : "I'm doing great, thank you for asking! What would you love to shop for on glamourgalleria.top today — ethnic wear, footwear, beauty, or a budget pick?";
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    if (/who are you|what can you do|^help[\s?!.]*$|^help me/i.test(lower)) {
      const reply =
        lang === 'hi-IN'
          ? 'मैं GG AI हूँ — glamourgalleria.top की आपकी शॉपिंग असिस्टेंट। आप रंग, श्रेणी, साइज़ या बजट पूछ सकते हैं, और GG PASS, कैश ऑन डिलीवरी व 8-दिन के एक्सचेंज की जानकारी भी ले सकते हैं।'
          : lang === 'bn-IN'
          ? 'আমি GG AI — glamourgalleria.top-এর আপনার শপিং অ্যাসিস্ট্যান্ট। আপনি যেকোনো রঙ, ক্যাটাগরি, সাইজ বা বাজেট বলে প্রোডাক্ট খুঁজতে পারেন এবং GG PASS, ক্যাশ অন ডেলিভারি ও ৮ দিনের এক্সচেঞ্জ নীতি সম্পর্কে জানতে পারেন।'
          : "I'm GG AI, your shopping assistant for glamourgalleria.top! Ask me for any product by color, size, or budget, explore our categories, or ask about Cash on Delivery, GG PASS, order tracking, and 8-day photo exchange.";
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    if (/bye|goodbye|good bye|বাই|बाय/i.test(lower)) {
      const reply =
        lang === 'hi-IN'
          ? 'अलविदा! glamourgalleria.top पर शॉपिंग करने के लिए धन्यवाद, फिर मिलेंगे!'
          : lang === 'bn-IN'
          ? 'আবার দেখা হবে! glamourgalleria.top-এ শপিং করার জন্য ধন্যবাদ।'
          : 'Goodbye! Happy shopping at glamourgalleria.top — come back anytime!';
      return { matched: true, remainderAfterGreeting: '', reply };
    }
    const reply =
      lang === 'hi-IN'
        ? 'जी बिल्कुल! बताइए आपको किस तरह का प्रोडक्ट या जानकारी चाहिए?'
        : lang === 'bn-IN'
        ? 'জি অবশ্যই! বলুন আপনার কোন প্রোডাক্ট বা তথ্য দেখতে চান?'
        : 'Got it! Tell me what product, category, or store info you would like next.';
    return { matched: true, remainderAfterGreeting: '', reply };
  }

  return {
    matched: false,
    remainderAfterGreeting: hasLeadingGreeting ? remainderAfterGreeting : trimmed,
  };
}

function buildFaqResponse(
  lower: string,
  lang: GgVoiceLanguage
): { action: GgAssistantActionType; spokenReply: string; displayReply: string } | null {
  if (
    /\b(reset|clear all|clear filter|clear search|show all products|all products)\b/i.test(lower) ||
    /(সব দেখাও|সব প্রোডাক্ট|फिल्टर हटाओ|सब दिखाओ)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'सभी फ़िल्टर हटा दिए गए हैं। अब आप पूरा कैटलॉग देख सकते हैं।'
        : lang === 'bn-IN'
        ? 'সব ফিল্টার রিসেট করা হয়েছে। এখন আপনি glamourgalleria.top-এর সব প্রোডাক্ট দেখতে পারবেন।'
        : 'Cleared all filters so you can browse the entire active collection on glamourgalleria.top.';
    return { action: 'reset', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(offer|offers|discount|sale|coupon|promo|deal|deals)\b/i.test(lower) ||
    /(অফার|ডিসকাউন্ট|ছাড়|ऑफर|छूट|सेल)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'यहाँ glamourgalleria.top के आज के खास डिस्काउंट और ऑफ़र प्रोडक्ट्स दिखाए जा रहे हैं।'
        : lang === 'bn-IN'
        ? 'এখন glamourgalleria.top-এর আজকের সেরা ডিসকাউন্ট ও অফার প্রোডাক্টগুলো দেখানো হচ্ছে।'
        : 'Here are the top active discount deals on glamourgalleria.top right now!';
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
      lang === 'hi-IN'
        ? 'आप अपने साइन्ड-इन अकाउंट के My Orders सेक्शन से लाइव डिलीवरी स्टेटस ट्रैक कर सकते हैं, ऑर्डर डिटेल्स देख सकते हैं और डिलीवरी के बाद 8-दिन के एक्सचेंज की रिक्वेस्ट भी कर सकते हैं।'
        : lang === 'bn-IN'
        ? 'আপনি আপনার সাইন-ইন করা অ্যাকাউন্টের My Orders সেকশন থেকে সরাসরি লাইভ অর্ডার স্ট্যাটাস ট্র্যাক করতে পারবেন এবং ডেলিভারির পর ৮ দিনের এক্সচেঞ্জ অনুরোধও করতে পারবেন।'
        : 'You can track live delivery status anytime from My Orders inside your signed-in glamourgalleria.top customer account, where you can also manage 8-day exchange requests after delivery.';
    return { action: 'orders', spokenReply: reply, displayReply: reply };
  }

  // 8-Day Exchange Policy with Photo Upload Support
  if (
    /\b(return|exchange|refund|policy|damaged|wrong item|photo upload)\b/i.test(lower) ||
    /(রিটার্ন|এক্সচেঞ্জ|ফেরত|পলিসি|নিয়ম|ছবি আপলোড|रिटर्न|एक्सचेंज|पॉलिसी|फोटो अपलोड)/i.test(
      lower
    )
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'glamourgalleria.top पर डिलीवरी के बाद 8-दिन की आसान एक्सचेंज पॉलिसी मिलती है। आप अपने अकाउंट के My Orders से फोटो अपलोड और व्हाट्सऐप नंबर के साथ सीधे एक्सचेंज रिक्वेस्ट सबमिट कर सकते हैं!'
        : lang === 'bn-IN'
        ? 'glamourgalleria.top-এ ডেলিভারির পর ৮ দিনের সহজ এক্সচেঞ্জ পলিসি রয়েছে। আপনি My Orders-এ গিয়ে প্রোডাক্টের ছবি আপলোড ও হোয়াটসঅ্যাপ নম্বর দিয়ে সরাসরি এক্সচেঞ্জের অনুরোধ করতে পারবেন।'
        : 'glamourgalleria.top offers an 8-day easy exchange policy after delivery! Simply open My Orders in your customer account, upload photos of the product, add your WhatsApp number, and submit your exchange request.';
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
        ? 'हमारे GG PASS की कीमत केवल ₹99 है और यह 28 दिनों के लिए वैलिड रहता है। एक बार एक्टिव होने पर यह एलिजिबल ऑर्डर्स पर ₹0 डिलीवरी चार्ज (फ्री डिलीवरी) का लाभ देता है! आप अपने कस्टमर अकाउंट से GG PASS एक्टिवेट कर सकते हैं।'
        : lang === 'bn-IN'
        ? 'আমাদের GG PASS মেম্বারশিপ মাত্র ₹99 এবং এর মেয়াদ ২৮ দিন। অ্যাক্টিভেট করলে যোগ্য অর্ডারগুলোতে ফ্রি ডেলিভারি (₹0 ডেলিভারি চার্জ) সুবিধা পাবেন। সাইন-ইন করা অ্যাকাউন্ট থেকেই এটি চালু করা যায়।'
        : 'Our GG PASS membership is ₹99 for 28 days and unlocks Free Delivery on eligible orders! Once activated and verified from your signed-in customer account, you enjoy ₹0 delivery charges for the full 28-day pass period.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Payment Methods (COD / Online Checkout)
  if (
    /\b(cod|cash on delivery|payment|pay|upi|checkout|online payment)\b/i.test(lower) ||
    /(ক্যাশ অন ডেলিভারি|পেমেন্ট|অনলাইন পেমেন্ট|চেকআউট|টাকা দেবো|कैश ऑन डिलीवरी|पेमेंट|ऑनलाइन पेमेंट|यूपीआई)/i.test(
      lower
    )
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'glamourgalleria.top पर आप कैश ऑन डिलीवरी (COD) और ऑनलाइन UPI पेमेंट दोनों तरीकों से सुरक्षित चेकआउट कर सकते हैं। GG PASS के साथ एलिजिबल ऑर्डर्स पर फ्री डिलीवरी भी मिलती है।'
        : lang === 'bn-IN'
        ? 'glamourgalleria.top-এ আপনি ক্যাশ অন ডেলিভারি (COD) এবং অনলাইন UPI চেকআউট—উভয় মাধ্যমেই সহজে অর্ডার করতে পারবেন। সাথে যোগ্য অর্ডারে GG PASS ফ্রি ডেলিভারি সুবিধাও রয়েছে।'
        : 'glamourgalleria.top supports both Cash on Delivery (COD) and convenient online UPI checkout! Simply add items to your cart and choose your preferred payment method at checkout.';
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
      lang === 'hi-IN'
        ? 'सहायता के लिए आप अपने कस्टमर अकाउंट के Support Chat में मैसेज भेज सकते हैं या My Orders से फोटो के साथ एक्सचेंज/हेल्प रिक्वेस्ट सबमिट कर सकते हैं। हमारी टीम व्हाट्सऐप और सपोर्ट टिकट के ज़रिए तुरंत मदद करती है।'
        : lang === 'bn-IN'
        ? 'যেকোনো সাহায্যের জন্য আপনার অ্যাকাউন্টের Support Chat-এ মেসেজ করতে পারেন অথবা My Orders থেকে ছবি আপলোড করে সরাসরি এক্সচেঞ্জ বা হেল্প রিকোয়েস্ট পাঠাতে পারেন।'
        : 'For help with orders, sizing, or exchanges, open Support Chat inside your customer account on glamourgalleria.top or submit an exchange/help request with photos directly from My Orders.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  // Website Overview & Available Categories
  if (
    /\b(categories|category|what do you sell|what is this website|about website|about site|about glamourgalleria|glamour galleria|glamourgalleria)\b/i.test(
      lower
    ) ||
    /(কী কী ক্যাটাগরি|কি কি ক্যাটাগরি|কী কী পাওয়া যায়|কি কি পাওয়া যায়|ওয়েবসাইট সম্পর্কে|ওয়েবসাইটে কী আছে|क्या क्या मिलता|कौन सी कैटेगरी|वेबसाइट के बारे)/i.test(
      lower
    )
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'glamourgalleria.top आपका फैशन और लाइफस्टाइल स्टोर है! यहाँ महिलाओं और पुरुषों के लिए साड़ी, कुर्ती व एथनिक वियर, विंटर वियर, टॉप्स, जूते, कॉस्मेटिक्स, परफ्यूम और ज्वेलरी उपलब्ध हैं — साथ ही कैश ऑन डिलीवरी, GG PASS फ्री डिलीवरी और 8-दिन की एक्सचेंज सुविधा भी मिलती है।'
        : lang === 'bn-IN'
        ? 'glamourgalleria.top হলো আপনার পছন্দের ফ্যাশন ও লাইফস্টাইল স্টোর! এখানে নারী ও পুরুষদের ফ্যাশন, শাড়ি, কুর্তি ও এথনিক ওয়্যার, উইন্টার ওয়্যার, টপস, জুতো, কসমেটিকস, পারফিউম এবং জুয়েলারি পাওয়া যায় — সাথে ক্যাশ অন ডেলিভারি, GG PASS ও ৮ দিনের এক্সচেঞ্জ সুবিধা রয়েছে।'
        : "Welcome to glamourgalleria.top (Glamour Galleria)! We offer Women's & Men's fashion, Sarees, Kurtis & Ethnic Wear, Winter Wear, Tops, Shoes, Cosmetics, Perfumes, and Jewellery — backed by COD & online checkout, ₹99 28-day GG PASS benefits, and our 8-day photo exchange policy.";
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

export async function processGgAiVoiceQuery<T extends GgVoiceProductItem>(params: {
  rawText: string;
  language: GgVoiceLanguage;
  catalogItems: T[];
  currencySymbol?: string;
  isBangladesh?: boolean;
  bdtRate?: number;
  isFirstInteraction?: boolean;
  externalResponder?: GgExternalAiResponder;
}): Promise<GgAssistantResult<T>> {
  const result = await evaluateGgAiVoiceQuery(params);
  if (
    params.isFirstInteraction &&
    result.userQuery &&
    !/glamourgalleria\.top/i.test(result.spokenReply)
  ) {
    const prefix =
      result.replyLanguage === 'bn-IN'
        ? 'নমস্কার, glamourgalleria.top-এ আপনাকে স্বাগতম! '
        : result.replyLanguage === 'hi-IN'
        ? 'नमस्ते, glamourgalleria.top में आपका स्वागत है! '
        : 'Hello, welcome to glamourgalleria.top! ';
    return {
      ...result,
      spokenReply: `${prefix}${result.spokenReply}`,
      displayReply: `${prefix}${result.displayReply}`,
    };
  }
  return result;
}

async function evaluateGgAiVoiceQuery<T extends GgVoiceProductItem>(params: {
  rawText: string;
  language: GgVoiceLanguage;
  catalogItems: T[];
  currencySymbol?: string;
  isBangladesh?: boolean;
  bdtRate?: number;
  isFirstInteraction?: boolean;
  externalResponder?: GgExternalAiResponder;
}): Promise<GgAssistantResult<T>> {
  const {
    rawText,
    language,
    catalogItems,
    currencySymbol = '₹',
    isBangladesh = false,
    bdtRate = 1.4,
    externalResponder,
  } = params;

  const userQuery = String(rawText || '').trim();
  const replyLanguage = resolveEffectiveLanguage(userQuery, language);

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
      spokenReply: convIntent.reply,
      displayReply: convIntent.reply,
    };
  }

  const effectiveInput = convIntent.remainderAfterGreeting || userQuery;

  // Normalize Hindi/Bengali scripts & digits into searchable catalog language
  let translated = normalizeBengaliHindiDigits(effectiveInput);
  for (const [pattern, replacement] of MULTILINGUAL_TERM_MAP) {
    translated = translated.replace(pattern, ` ${replacement} `);
  }
  const lowerTranslated = translated.replace(/\s+/g, ' ').trim().toLowerCase();

  // 2. Check store intent / FAQ commands
  const faqMatch = buildFaqResponse(
    `${effectiveInput.toLowerCase()} ${lowerTranslated}`,
    replyLanguage
  );
  if (faqMatch && faqMatch.action !== 'offers') {
    return {
      action: faqMatch.action,
      replyLanguage,
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: [],
      recommendedReasons: {},
      totalMatchCount: 0,
      isAlternativeRecommendation: false,
      spokenReply: faqMatch.spokenReply,
      displayReply: faqMatch.displayReply,
    };
  }

  const { priceRangeFilter, maxPrice, minPrice } =
    extractPriceConstraint(lowerTranslated);
  const detectedSize = extractSizeConstraint(lowerTranslated);

  let detectedGender: GgGenderFilter | undefined;
  if (/\b(women|woman|womens|ladies|girl|girls)\b/i.test(lowerTranslated)) {
    detectedGender = 'women';
  } else if (/\b(men|man|mens|gents|boy|boys)\b/i.test(lowerTranslated)) {
    detectedGender = 'men';
  } else if (/\b(unisex|both)\b/i.test(lowerTranslated)) {
    detectedGender = 'unisex';
  }

  const detectedCategory = detectCategoryFromTerms(lowerTranslated);

  const cleanTokens = lowerTranslated
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_FILLER_WORDS.has(t))
    .filter((t) => !(maxPrice && t === String(maxPrice)))
    .filter((t) => !(minPrice && t === String(minPrice)))
    .filter((t) => !(detectedSize && t.toUpperCase() === detectedSize));

  const uniqueTokens = Array.from(new Set(cleanTokens));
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
      maxPrice,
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
        scored.push({ item, score, specificHits, fullMatch });
      }
    }
    scored.sort((a, b) => {
      if (b.specificHits !== a.specificHits) return b.specificHits - a.specificHits;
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
    const priceLabel = isBangladesh
      ? formatBdt(convertInrToBdt(topItem.price, bdtRate))
      : formatCurrency(topItem.price, currencySymbol);
    const discountNote =
      topItem.originalPrice && topItem.originalPrice > topItem.price
        ? ` (${Math.round(((topItem.originalPrice - topItem.price) / topItem.originalPrice) * 100)}% off)`
        : '';

    let spokenReply = '';
    if (replyLanguage === 'hi-IN') {
      spokenReply = `जी बिल्कुल! मुझे ${primaryInStock.length} शानदार इन-स्टॉक प्रोडक्ट मिले हैं। सबसे बेहतरीन विकल्प ${topItem.name} है, कीमत ${priceLabel}${discountNote} — 8-दिन के आसान एक्सचेंज के साथ उपलब्ध है।`;
    } else if (replyLanguage === 'bn-IN') {
      spokenReply = `দারুণ পছন্দ! আপনার জন্য ${primaryInStock.length}টি স্টকে থাকা প্রোডাক্ট পেয়েছি। সেরা পছন্দ হতে পারে ${topItem.name}, দাম ${priceLabel}${discountNote} — সাথে থাকছে ৮ দিনের সহজ এক্সচেঞ্জ সুবিধা।`;
    } else {
      spokenReply = `I found ${primaryInStock.length} in-stock ${
        primaryInStock.length === 1 ? 'match' : 'matches'
      } for you! A top pick is ${topItem.name} at ${priceLabel}${discountNote}, ready to ship with 8-day easy exchange.`;
    }

    return {
      action: 'search',
      replyLanguage,
      userQuery,
      appliedSearchQuery: appliedSearchQuery || detectedCategory || '',
      matchedProducts,
      recommendedReasons: reasons,
      totalMatchCount: primaryInStock.length,
      isAlternativeRecommendation: false,
      detectedCategory,
      detectedGender,
      detectedPriceRange: priceRangeFilter,
      detectedSize,
      maxPrice,
      spokenReply,
      displayReply: spokenReply,
    };
  }

  // 4. Exact item is OUT OF STOCK or requested attributes are currently unavailable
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

  if (outOfStockItemName && leadAlt) {
    if (replyLanguage === 'hi-IN') {
      persuasiveReply = `${outOfStockItemName} अभी आउट ऑफ स्टॉक है, लेकिन चिंता न करें! इसी स्टाइल में ${leadAlt.name} (${leadAltPrice}) अभी स्टॉक में तैयार है — पहनने में बेहद आरामदायक और 8-दिन के आसान एक्सचेंज के साथ आता है। नीचे दिए गए विकल्प ज़रूर देखें!`;
    } else if (replyLanguage === 'bn-IN') {
      persuasiveReply = `${outOfStockItemName} এই মুহূর্তে আউট অফ স্টক রয়েছে, তবে একদম চিন্তা করবেন না! একই স্টাইলে ${leadAlt.name} (${leadAltPrice}) এখনই স্টকে আছে — এটি খুব জনপ্রিয় ও সাথে থাকছে ৮ দিনের সহজ এক্সচেঞ্জ গ্যারান্টি। নিচের বিকল্পগুলো দেখতে পারেন!`;
    } else {
      persuasiveReply = `Our ${outOfStockItemName} is currently out of stock, but you'll love ${leadAlt.name} at ${leadAltPrice} — it's in stock with a very similar style and backed by our 8-day easy exchange assurance. Tap any option below to take a closer look!`;
    }
  } else if (leadAlt) {
    if (replyLanguage === 'hi-IN') {
      persuasiveReply = `"${userQuery}" जैसा ठीक वही प्रोडक्ट अभी उपलब्ध नहीं है, लेकिन आपके लिए ${leadAlt.name} (${leadAltPrice}) सबसे बढ़िया विकल्प हो सकता है! यह अभी इन-स्टॉक है, शानदार क्वालिटी के साथ और 8-दिन के एक्सचेंज सपोर्ट के साथ मिलता है।`;
    } else if (replyLanguage === 'bn-IN') {
      persuasiveReply = `"${userQuery}"-এর একদম হুবহু ম্যাচটি এই মুহূর্তে স্টকে নেই, তবে আপনার পছন্দের কাছাকাছি দারুণ একটি অপশন হলো ${leadAlt.name} (${leadAltPrice})! এটি এখনই স্টকে আছে এবং ৮ দিনের সহজ এক্সচেঞ্জ সুবিধা পাবেন।`;
    } else {
      persuasiveReply = `That exact match for "${userQuery}" isn't currently available in our catalog, but I picked closely matching in-stock alternatives like ${leadAlt.name} (${leadAltPrice})! Customers love the style and value, plus it includes 8-day easy exchange.`;
    }
  } else {
    if (replyLanguage === 'hi-IN') {
      persuasiveReply = `अभी "${userQuery}" के लिए कोई प्रोडक्ट उपलब्ध नहीं है। कृपया कोई और नाम या श्रेणी बताएं।`;
    } else if (replyLanguage === 'bn-IN') {
      persuasiveReply = `এই মুহূর্তে "${userQuery}" অনুযায়ী কোনো প্রোডাক্ট স্টকে নেই। অন্য কোনো নাম বা ক্যাটাগরি বলুন।`;
    } else {
      persuasiveReply = `We don't have items matching "${userQuery}" in stock right now. Try asking for sarees, kurtis, footwear, or jewellery!`;
    }
  }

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
    maxPrice,
    spokenReply: persuasiveReply,
    displayReply: persuasiveReply,
  };
}
