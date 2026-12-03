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
  | 'search'
  | 'offers'
  | 'reset'
  | 'cart'
  | 'orders'
  | 'faq';

export interface GgAssistantResult<T extends GgVoiceProductItem = GgVoiceProductItem> {
  action: GgAssistantActionType;
  userQuery: string;
  appliedSearchQuery: string;
  matchedProducts: T[];
  totalMatchCount: number;
  detectedCategory?: string;
  detectedGender?: GgGenderFilter;
  detectedPriceRange?: GgPriceRangeFilter;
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

export function cancelSpeechSynthesis(): void {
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

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = lang;
    utterance.rate = 1;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    if (Array.isArray(voices) && voices.length > 0) {
      const targetPrefix = lang.split('-')[0].toLowerCase();
      const exactVoice = voices.find(
        (v) => v.lang.toLowerCase() === lang.toLowerCase()
      );
      const prefixVoice =
        exactVoice ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
      const englishFallback =
        prefixVoice ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (englishFallback) {
        utterance.voice = englishFallback;
      }
    }

    utterance.onstart = () => options?.onStart?.();
    utterance.onend = () => options?.onEnd?.();
    utterance.onerror = () => options?.onError?.();

    window.speechSynthesis.speak(utterance);
  } catch {
    options?.onError?.();
  }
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
  [/গয়না|গহনা|গহনাপত্র|गहने|आभूषण|\bgahne\b|\bgoyna\b/gi, 'jewellery'],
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
  [/ছেলেদের|পুরুষদের|লড়কোঁ|लड़कों|पुरुषों|मर्दों|\bmens\b|\bmen's\b|\bgents\b/gi, 'men'],
  [/মেয়েদের|মহিলাদের|নারীদের|लड़कियों|महिलाओं|\bwomens\b|\bwomen's\b|\bladies\b/gi, 'women'],
];

const STOP_FILLER_WORDS = new Set([
  'show', 'me', 'find', 'search', 'for', 'please', 'i', 'want', 'need', 'looking',
  'buy', 'get', 'can', 'you', 'some', 'best', 'good', 'nice', 'in', 'with', 'the',
  'a', 'an', 'of', 'on', 'to', 'and', 'or', 'price', 'rupees', 'rs', 'inr', 'bdt',
  'taka', 'under', 'below', 'less', 'than', 'within', 'above', 'over', 'from',
  'dikhao', 'dikhaiye', 'chahiye', 'batao', 'karo', 'ke', 'andar', 'tak', 'wala',
  'wali', 'ka', 'ki', 'ko', 'dekhau', 'dekhao', 'chai', 'dao', 'er', 'modhye',
  'niche', 'daam', 'টাকা', 'টাকার', 'মধ্যে', 'নিচে', 'উপরে', 'দেখাও', 'দিন', 'চাই', 'খুঁজে',
  'दिखाओ', 'दिखाइए', 'चाहिए', 'बताओ', 'के', 'अंदर', 'तक', 'नीचे', 'रुपये', 'वाला', 'वाली',
]);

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

function extractPriceConstraint(normalized: string): {
  priceRangeFilter?: GgPriceRangeFilter;
  maxPrice?: number;
  minPrice?: number;
} {
  const lower = normalizeBengaliHindiDigits(normalized).toLowerCase();
  const underMatch = lower.match(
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
    /(?:above|over|more than|above|minimum|min|উপরে|বেশি|ज्यादा|ऊपर)\s*(?:rs\.?|₹|inr|bdt)?\s*(\d{2,6})/i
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
  // Exact category substring check (longest names first)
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
        ? 'সব ফিল্টার রিসেট করা হয়েছে। এখন আপনি সব প্রোডাক্ট দেখতে পারবেন।'
        : 'Cleared all filters so you can browse all storefront products.';
    return { action: 'reset', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(offer|offers|discount|sale|coupon|promo|deal|deals)\b/i.test(lower) ||
    /(অফার|ডিসকাউন্ট|ছাড়|ऑफर|छूट|सेल)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'यहाँ आज के खास डिस्काउंट और ऑफ़र प्रोडक्ट्स दिखाए जा रहे हैं।'
        : lang === 'bn-IN'
        ? 'এখন আজকের সেরা ডিসকাউন্ট ও অফার প্রোডাক্টগুলো দেখানো হচ্ছে।'
        : 'Opening active discount deals and special offers for you.';
    return { action: 'offers', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(my cart|open cart|view cart|shopping bag|checkout)\b/i.test(lower) ||
    /(কার্ট দেখাও|कार्ट दिखाओ)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'आपका शॉपिंग कार्ट खोल रहे हैं।'
        : lang === 'bn-IN'
        ? 'আপনার শপিং কার্ট খোলা হচ্ছে।'
        : 'Opening your shopping cart.';
    return { action: 'cart', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(track order|my order|my orders|order status)\b/i.test(lower) ||
    /(অর্ডার স্ট্যাটাস|আমার অর্ডার|मेरा ऑर्डर|ऑर्डर ट्रैक)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'आपके ऑर्डर्स सेक्शन को खोल रहे हैं।'
        : lang === 'bn-IN'
        ? 'আপনার অর্ডার তালিকা খোলা হচ্ছে।'
        : 'Opening your orders history so you can check order status.';
    return { action: 'orders', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(delivery charge|shipping|cod|cash on delivery|free delivery|subscription)\b/i.test(
      lower
    ) ||
    /(ডেলিভারি|ক্যাশ অন ডেলিভারি|डिलीवरी|कैश ऑन डिलीवरी)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'हम कैश ऑन डिलीवरी और ऑनलाइन पेमेंट दोनों सपोर्ट करते हैं। ₹99 के 28-दिन फ्री डिलीवरी पास के साथ सभी ऑर्डर पर फ्री डिलीवरी मिलती है।'
        : lang === 'bn-IN'
        ? 'আমরা ক্যাশ অন ডেলিভারি ও অনলাইন পেমেন্ট সাপোর্ট করি। ₹99-এর 28 দিনের সাবস্ক্রিপশনে সব অর্ডারে ফ্রি ডেলিভারি পাওয়া যায়।'
        : 'We support both Cash on Delivery and online UPI payments. Online orders also qualify for free delivery with our ₹99 28-day pass.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  if (
    /\b(return|exchange|refund|policy)\b/i.test(lower) ||
    /(রিটার্ন|এক্সচেঞ্জ|রिटर्न)/i.test(lower)
  ) {
    const reply =
      lang === 'hi-IN'
        ? 'डिलीवरी के बाद आप My Orders से आसानी से रिटर्न या एक्सचेंज रिक्वेस्ट कर सकते हैं।'
        : lang === 'bn-IN'
        ? 'ডেলিভারির পরে আপনি My Orders সেকশন থেকে সহজেই এক্সচেঞ্জ বা রিটার্ন অনুরোধ করতে পারবেন।'
        : 'After delivery, you can request an order exchange directly from the My Orders tab.';
    return { action: 'faq', spokenReply: reply, displayReply: reply };
  }

  return null;
}

export async function processGgAiVoiceQuery<T extends GgVoiceProductItem>(params: {
  rawText: string;
  language: GgVoiceLanguage;
  catalogItems: T[];
  currencySymbol?: string;
  isBangladesh?: boolean;
  bdtRate?: number;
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
  if (!userQuery) {
    const emptyMsg =
      language === 'hi-IN'
        ? 'कृपया बताएं कि आप क्या खोजना चाहते हैं, जैसे लाल साड़ी या कुर्ती।'
        : language === 'bn-IN'
        ? 'দয়া করে বলুন আপনি কী খুঁজছেন, যেমন লাল শাড়ি বা কুর্তি।'
        : 'Tell me what you are looking for, such as a red saree, kurti, shoes, or today deals.';
    return {
      action: 'faq',
      userQuery: '',
      appliedSearchQuery: '',
      matchedProducts: [],
      totalMatchCount: 0,
      spokenReply: emptyMsg,
      displayReply: emptyMsg,
    };
  }

  // Normalize Hindi/Bengali scripts & digits into searchable catalog language
  let translated = normalizeBengaliHindiDigits(userQuery);
  for (const [pattern, replacement] of MULTILINGUAL_TERM_MAP) {
    translated = translated.replace(pattern, ` ${replacement} `);
  }
  const lowerTranslated = translated.replace(/\s+/g, ' ').trim().toLowerCase();

  // Check store intent / FAQ commands first
  const faqMatch = buildFaqResponse(
    `${userQuery.toLowerCase()} ${lowerTranslated}`,
    language
  );
  if (faqMatch && faqMatch.action !== 'offers') {
    return {
      action: faqMatch.action,
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: [],
      totalMatchCount: 0,
      spokenReply: faqMatch.spokenReply,
      displayReply: faqMatch.displayReply,
    };
  }

  const { priceRangeFilter, maxPrice, minPrice } =
    extractPriceConstraint(lowerTranslated);

  let detectedGender: GgGenderFilter | undefined;
  if (/\b(women|woman|womens|ladies|girl|girls)\b/i.test(lowerTranslated)) {
    detectedGender = 'women';
  } else if (/\b(men|man|mens|gents|boy|boys)\b/i.test(lowerTranslated)) {
    detectedGender = 'men';
  } else if (/\b(unisex|both)\b/i.test(lowerTranslated)) {
    detectedGender = 'unisex';
  }

  const detectedCategory = detectCategoryFromTerms(lowerTranslated);

  // Clean search terms (strip filler words and numeric price limits)
  const cleanTokens = lowerTranslated
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_FILLER_WORDS.has(t))
    .filter((t) => !(maxPrice && t === String(maxPrice)))
    .filter((t) => !(minPrice && t === String(minPrice)));

  const uniqueTokens = Array.from(new Set(cleanTokens));
  const appliedSearchQuery = uniqueTokens.join(' ').trim();

  // Handle discounted/offers catalog query
  if (faqMatch?.action === 'offers') {
    const discounted = catalogItems
      .filter(
        (it) =>
          (it.originalPrice && it.originalPrice > it.price) &&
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
    const spokenReply =
      topDeals.length > 0
        ? language === 'hi-IN'
          ? `हमें ${discounted.length} डिस्काउंट वाले प्रोडक्ट मिले हैं। ऊपर से ${topDeals[0].name} ${currencySymbol}${topDeals[0].price} में उपलब्ध है।`
          : language === 'bn-IN'
          ? `আপনার জন্য ${discounted.length}টি ডিসকাউন্ট প্রোডাক্ট পাওয়া গেছে। যেমন ${topDeals[0].name}।`
          : `I found ${discounted.length} products on discount, starting with ${topDeals[0].name}.`
        : faqMatch.spokenReply;

    return {
      action: 'offers',
      userQuery,
      appliedSearchQuery: '',
      matchedProducts: topDeals,
      totalMatchCount: discounted.length,
      detectedPriceRange: priceRangeFilter,
      maxPrice,
      spokenReply,
      displayReply: spokenReply,
    };
  }

  // Filter and rank live Firestore catalog items
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of catalogItems) {
    if (maxPrice !== undefined && item.price > maxPrice) continue;
    if (minPrice !== undefined && item.price < minPrice) continue;

    if (detectedGender && detectedGender !== 'ALL') {
      const aud = inferProductAudience(item);
      if (detectedGender === 'men' && aud === 'Women') continue;
      if (detectedGender === 'women' && aud === 'Men') continue;
    }

    let score = 0;
    let matchedQuery = false;

    if (appliedSearchQuery) {
      const searchRes = scoreProductSearchMatch(item, appliedSearchQuery);
      if (searchRes.matched) {
        score += searchRes.score;
        matchedQuery = true;
      } else if (uniqueTokens.length > 1) {
        let tokenHits = 0;
        for (const tok of uniqueTokens) {
          const r = scoreProductSearchMatch(item, tok);
          if (r.matched) {
            tokenHits += 1;
            score += Math.round(r.score * 0.45);
          }
        }
        if (tokenHits > 0) matchedQuery = true;
      }
    }

    if (detectedCategory && item.category === detectedCategory) {
      score += 220;
      matchedQuery = true;
    }

    // Price-only query (e.g. "show products under 500")
    if (!appliedSearchQuery && !detectedCategory && (maxPrice !== undefined || minPrice !== undefined || detectedGender)) {
      matchedQuery = true;
      score += 100 + (item.highlighted ? 30 : 0);
    }

    if (matchedQuery) {
      if (item.highlighted) score += 25;
      if (item.isGold) score += 10;
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const matchedProducts = scored.slice(0, 6).map((s) => s.item);

  // Optional external AI responder hook if configured in future without requiring keys
  if (matchedProducts.length === 0 && externalResponder) {
    try {
      const ext = await externalResponder({
        query: userQuery,
        language,
        catalogCount: catalogItems.length,
      });
      if (ext?.reply) {
        return {
          action: 'search',
          userQuery,
          appliedSearchQuery: ext.searchTerms || appliedSearchQuery,
          matchedProducts: [],
          totalMatchCount: 0,
          detectedCategory,
          detectedGender,
          detectedPriceRange: priceRangeFilter,
          maxPrice,
          spokenReply: ext.reply,
          displayReply: ext.reply,
        };
      }
    } catch {
      // fall through gracefully to local reply
    }
  }

  let spokenReply = '';
  if (matchedProducts.length > 0) {
    const topItem = matchedProducts[0];
    const priceLabel = isBangladesh
      ? formatBdt(convertInrToBdt(topItem.price, bdtRate))
      : formatCurrency(topItem.price, currencySymbol);

    if (language === 'hi-IN') {
      spokenReply = `${scored.length} प्रोडक्ट मिले हैं। सबसे अच्छा विकल्प ${topItem.name} है, कीमत ${priceLabel}।`;
    } else if (language === 'bn-IN') {
      spokenReply = `আপনার জন্য ${scored.length}টি প্রোডাক্ট পাওয়া গেছে। প্রথম পছন্দ ${topItem.name}, দাম ${priceLabel}।`;
    } else {
      spokenReply = `I found ${scored.length} matching ${
        scored.length === 1 ? 'product' : 'products'
      }. Top match is ${topItem.name} at ${priceLabel}.`;
    }
  } else {
    if (language === 'hi-IN') {
      spokenReply = `माफ कीजिए, "${userQuery}" के लिए अभी कोई मिलता-जुलता प्रोडक्ट नहीं मिला। कोई दूसरा शब्द या श्रेणी आज़माएं।`;
    } else if (language === 'bn-IN') {
      spokenReply = `দুঃখিত, "${userQuery}" অনুযায়ী কোনো প্রোডাক্ট পাওয়া যায়নি। অন্য নাম বা ক্যাটাগরি দিয়ে চেষ্টা করুন।`;
    } else {
      spokenReply = `Sorry, I couldn't find any products matching "${userQuery}". Try another keyword, color, or category.`;
    }
  }

  return {
    action: 'search',
    userQuery,
    appliedSearchQuery: appliedSearchQuery || detectedCategory || '',
    matchedProducts,
    totalMatchCount: scored.length,
    detectedCategory,
    detectedGender,
    detectedPriceRange: priceRangeFilter,
    maxPrice,
    spokenReply,
    displayReply: spokenReply,
  };
}
