export type GgLearnedLanguage = string;

export type GgLearnedPriceRange =
  | 'ALL'
  | 'under_299'
  | '300_599'
  | '600_999'
  | '1000_plus';

export type GgUserTone =
  | 'casual'
  | 'browsing'
  | 'price_sensitive'
  | 'confused'
  | 'urgent'
  | 'frustrated';

export interface GgConversationMemory {
  category?: string;
  gender?: 'ALL' | 'women' | 'men' | 'unisex';
  color?: string;
  size?: string;
  maxPrice?: number;
  minPrice?: number;
  priceRange?: GgLearnedPriceRange;
  lastMatchedProductIds?: string[];
  lastLowestMatchedPrice?: number;
  lastAction?: string;
  turnCount: number;
}

export interface GgLearnedSynonymEntry {
  target: string;
  hits: number;
  updatedAt: number;
}

export interface GgLearnedQuestionPattern {
  key: string;
  label: string;
  query: string;
  lang: GgLearnedLanguage;
  count: number;
  lastUsedAt: number;
}

export interface GgAiLearningProfile {
  version: number;
  totalInteractions: number;
  languageCounts: Record<GgLearnedLanguage, number>;
  categoryAffinity: Record<string, number>;
  priceBracketCounts: Record<GgLearnedPriceRange, number>;
  learnedSynonyms: Record<string, GgLearnedSynonymEntry>;
  frequentPatterns: Record<string, GgLearnedQuestionPattern>;
  clickedProductCategories: Record<string, number>;
  updatedAt: number;
}

const GG_AI_LEARNING_STORAGE_KEY = 'gg_ai_learning_profile_v1';

const COMMON_STOP_WORDS = new Set([
  'the', 'is', 'are', 'a', 'an', 'of', 'in', 'to', 'for', 'with', 'and', 'or',
  'me', 'my', 'you', 'your', 'we', 'our', 'do', 'does', 'have', 'has', 'any',
  'what', 'which', 'how', 'can', 'will', 'please', 'show', 'find', 'give',
  'want', 'need', 'looking', 'buy', 'get', 'some', 'best', 'good', 'nice',
  'under', 'below', 'less', 'than', 'within', 'above', 'over', 'from', 'on',
  'এই', 'এটা', 'সেটা', 'এগুলোর', 'মধ্যে', 'কোনটা', 'আছে', 'কি', 'কী', 'দেখাও', 'দিন',
  'বলুন', 'চাই', 'জন্য', 'টাকা', 'টাকার', 'নিচে', 'উপরে', 'কম', 'বেশি', 'কোন', 'ভালো',
  'यह', 'वो', 'इसमें', 'से', 'कौन', 'है', 'क्या', 'दिखाओ', 'चाहिए', 'बताओ', 'के', 'अंदर', 'नीचे',
  'ei', 'egulor', 'modhye', 'konta', 'ache', 'kono', 'dekhao', 'dao', 'chai', 'koto', 'daam', 'taka',
]);

// Regional & colloquial Banglish / Hinglish / Bengali / Hindi normalization dictionary
// Learns dynamically on top of these foundational mappings
export const REGIONAL_SYNONYM_MAP: Array<[RegExp, string]> = [
  // Clothing / Apparel / Ethnic
  [/জামা|পোশাক|ড্রেস|কাপড়|\bjama\b|\bposhak\b/gi, 'dress kurti'],
  [/সেলোয়ার কামিজ|থ্রি পিস|थ्री पीस|\b3 piece\b|\bthree piece\b/gi, 'salwar kurti'],
  [/শীতের পোশাক|শীতের কাপড়|সর্দি কা কাপড়া|\bsheet er\b|\bshiter\b/gi, 'winter jacket sweater'],
  [/টপ|টপস|टॉप|\btop\b|\btops\b/gi, 'top'],
  [/পাজামা|পালাজো|প্লাজো|पलाज़ो|लेगिंग्स/gi, 'bottom wear palazzo'],

  // Saree variations (Banglish / Hinglish / Bengali / Hindi)
  [/শাড়ি|শাড়ি|শাড়ী|শাড়ী|\bshari\b|\bsaree\b|\bsari\b/gi, 'saree'],
  [/তাঁত|তাঁতের|\btant\b|\btanter\b/gi, 'tant cotton'],
  [/জামদানি|जामदानी|\bjamdani\b/gi, 'jamdani'],
  [/কাঞ্জিভরম|कांजीवरम|\bkanjivaram\b/gi, 'kanjivaram silk'],

  // Footwear
  [/জুতা|জুতো|চপ্পল|স্লিপার|चप्पल|\bjuta\b|\bjuto\b|\bchappal\b/gi, 'shoes sandals'],
  [/বুটের|বুট|बूट/gi, 'boots shoes'],

  // Jewellery & Beauty
  [/দাম|প্রাইস|\bdaam\b|\bdam\b|\bkimat\b|\bkeemat\b/gi, 'price'],
  [/কানের দুল|দুল|झुमके|बाली|\bdul\b|\bjhumka\b/gi, 'earrings jewellery'],
  [/সাজ|সাজগোজ|রুপচর্চা|श्रृंगार/gi, 'cosmetics jewellery'],
  [/ক্রিম|ময়েশ্চারাইজার|लोशन|\bcream\b/gi, 'skincare'],
  [/আতর|সুগন্ধি|সেন্ট|महक|\batar\b|\bscent\b/gi, 'perfume'],

  // Policy & Commerce Regional Phrases
  [/ফেরত|বদল|বদলানো|পাল্টানো|वापसी|\bferot\b|\bbodol\b|\bpalta/gi, 'exchange return'],
  [/টাকা হাতে|হাতে টাকা|ক্যাশ ডেলিভারি|\bcash delivery\b|\bhate taka\b/gi, 'cash on delivery'],
  [/ডেলিভারি কবে|কবে পাব|কোথায় আছে|\bkothay\b|\bkobe pabo\b/gi, 'track order'],
];

export function createEmptyLearningProfile(): GgAiLearningProfile {
  return {
    version: 1,
    totalInteractions: 0,
    languageCounts: { 'en-IN': 0, 'hi-IN': 0, 'bn-IN': 0 },
    categoryAffinity: {},
    priceBracketCounts: {
      ALL: 0,
      under_299: 0,
      '300_599': 0,
      '600_999': 0,
      '1000_plus': 0,
    },
    learnedSynonyms: {},
    frequentPatterns: {},
    clickedProductCategories: {},
    updatedAt: Date.now(),
  };
}

export function readGgAiLearningProfile(): GgAiLearningProfile {
  try {
    if (typeof localStorage === 'undefined') return createEmptyLearningProfile();
    const raw = localStorage.getItem(GG_AI_LEARNING_STORAGE_KEY);
    if (!raw) return createEmptyLearningProfile();
    const parsed = JSON.parse(raw) as Partial<GgAiLearningProfile>;
    const base = createEmptyLearningProfile();
    const parsedLangCounts: Record<string, number> = {};
    if (parsed.languageCounts && typeof parsed.languageCounts === 'object') {
      for (const [k, v] of Object.entries(parsed.languageCounts)) {
        parsedLangCounts[k] = Number(v) || 0;
      }
    }
    return {
      version: 1,
      totalInteractions: Number(parsed.totalInteractions) || 0,
      languageCounts: {
        ...base.languageCounts,
        ...parsedLangCounts,
      },
      categoryAffinity:
        parsed.categoryAffinity && typeof parsed.categoryAffinity === 'object'
          ? parsed.categoryAffinity
          : base.categoryAffinity,
      priceBracketCounts: {
        ...base.priceBracketCounts,
        ...(parsed.priceBracketCounts && typeof parsed.priceBracketCounts === 'object'
          ? parsed.priceBracketCounts
          : {}),
      },
      learnedSynonyms:
        parsed.learnedSynonyms && typeof parsed.learnedSynonyms === 'object'
          ? parsed.learnedSynonyms
          : {},
      frequentPatterns:
        parsed.frequentPatterns && typeof parsed.frequentPatterns === 'object'
          ? parsed.frequentPatterns
          : {},
      clickedProductCategories:
        parsed.clickedProductCategories && typeof parsed.clickedProductCategories === 'object'
          ? parsed.clickedProductCategories
          : {},
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return createEmptyLearningProfile();
  }
}

export function saveGgAiLearningProfile(profile: GgAiLearningProfile): void {
  try {
    if (typeof localStorage === 'undefined') return;
    // Prune synonyms (keep top 60) and frequent patterns (keep top 40) to stay compact
    const prunedSynonyms: Record<string, GgLearnedSynonymEntry> = {};
    Object.entries(profile.learnedSynonyms)
      .sort((a, b) => b[1].hits - a[1].hits || b[1].updatedAt - a[1].updatedAt)
      .slice(0, 60)
      .forEach(([k, v]) => {
        prunedSynonyms[k] = v;
      });

    const prunedPatterns: Record<string, GgLearnedQuestionPattern> = {};
    Object.entries(profile.frequentPatterns)
      .sort((a, b) => b[1].count - a[1].count || b[1].lastUsedAt - a[1].lastUsedAt)
      .slice(0, 40)
      .forEach(([k, v]) => {
        prunedPatterns[k] = v;
      });

    const compact: GgAiLearningProfile = {
      ...profile,
      learnedSynonyms: prunedSynonyms,
      frequentPatterns: prunedPatterns,
      updatedAt: Date.now(),
    };
    localStorage.setItem(GG_AI_LEARNING_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage errors cleanly
  }
}

export function applyLearnedAndRegionalSynonyms(
  text: string,
  profile: GgAiLearningProfile = readGgAiLearningProfile()
): string {
  let out = String(text || '');
  for (const [pattern, replacement] of REGIONAL_SYNONYM_MAP) {
    out = out.replace(pattern, ` ${replacement} `);
  }

  // Apply dynamically learned token mappings
  const tokens = out.split(/\s+/).filter(Boolean);
  if (tokens.length > 0 && Object.keys(profile.learnedSynonyms).length > 0) {
    const expanded: string[] = [];
    for (const tok of tokens) {
      expanded.push(tok);
      const cleanTok = tok.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, '');
      const learned = profile.learnedSynonyms[cleanTok];
      if (learned && learned.target && learned.target !== cleanTok) {
        expanded.push(learned.target);
      }
    }
    out = expanded.join(' ');
  }

  return out.replace(/\s+/g, ' ').trim();
}

export function recordGgAiLearnedInteraction(input: {
  rawQuery: string;
  language: GgLearnedLanguage;
  detectedCategory?: string;
  detectedPriceRange?: GgLearnedPriceRange;
  action: string;
  matchedTokensCount: number;
  unrecognizedTokens?: string[];
  fuzzyCorrections?: Array<{ typo: string; target: string }>;
}): GgAiLearningProfile {
  const profile = readGgAiLearningProfile();
  profile.totalInteractions += 1;
  profile.languageCounts[input.language] =
    (profile.languageCounts[input.language] || 0) + 1;

  if (input.detectedCategory) {
    profile.categoryAffinity[input.detectedCategory] =
      (profile.categoryAffinity[input.detectedCategory] || 0) + 1;
  }

  if (input.detectedPriceRange && input.detectedPriceRange !== 'ALL') {
    profile.priceBracketCounts[input.detectedPriceRange] =
      (profile.priceBracketCounts[input.detectedPriceRange] || 0) + 1;
  }

  // Auto-learn typo -> canonical term mappings discovered during search
  if (input.fuzzyCorrections && input.fuzzyCorrections.length > 0) {
    for (const fc of input.fuzzyCorrections) {
      const typo = fc.typo.toLowerCase().trim();
      const target = fc.target.toLowerCase().trim();
      if (typo.length >= 3 && target.length >= 3 && typo !== target) {
        const prev = profile.learnedSynonyms[typo];
        profile.learnedSynonyms[typo] = {
          target,
          hits: (prev?.hits || 0) + 1,
          updatedAt: Date.now(),
        };
      }
    }
  }

  // Self-learn co-occurring unknown regional/slang words when a category or successful search matched
  if (
    input.detectedCategory &&
    input.matchedTokensCount > 0 &&
    input.unrecognizedTokens &&
    input.unrecognizedTokens.length > 0
  ) {
    const catLower = input.detectedCategory.toLowerCase();
    for (const tok of input.unrecognizedTokens) {
      const clean = tok.toLowerCase().trim();
      if (
        clean.length >= 3 &&
        !COMMON_STOP_WORDS.has(clean) &&
        !catLower.includes(clean)
      ) {
        const prev = profile.learnedSynonyms[clean];
        // Reinforce cautiously only when word repeatedly co-occurs with category
        profile.learnedSynonyms[clean] = {
          target: prev?.target || catLower.split(/\s+/)[0],
          hits: (prev?.hits || 0) + 1,
          updatedAt: Date.now(),
        };
      }
    }
  }

  // Track common shopping/FAQ patterns so quick chips adapt over time
  const cleanQuery = input.rawQuery.trim();
  if (
    cleanQuery.length >= 4 &&
    cleanQuery.length <= 60 &&
    input.action !== 'chat'
  ) {
    const key =
      input.detectedCategory && input.detectedPriceRange && input.detectedPriceRange !== 'ALL'
        ? `cat:${input.detectedCategory}:${input.detectedPriceRange}:${input.language}`
        : input.detectedCategory
        ? `cat:${input.detectedCategory}:${input.language}`
        : `q:${cleanQuery.toLowerCase().slice(0, 32)}`;

    const shortLabel = buildCompactPatternLabel(
      cleanQuery,
      input.detectedCategory,
      input.detectedPriceRange,
      input.language
    );
    const existing = profile.frequentPatterns[key];
    profile.frequentPatterns[key] = {
      key,
      label: shortLabel,
      query: existing?.query || cleanQuery,
      lang: input.language,
      count: (existing?.count || 0) + 1,
      lastUsedAt: Date.now(),
    };
  }

  saveGgAiLearningProfile(profile);
  return profile;
}

export function recordGgAiProductSelection(category?: string): void {
  if (!category) return;
  const profile = readGgAiLearningProfile();
  profile.clickedProductCategories[category] =
    (profile.clickedProductCategories[category] || 0) + 2;
  profile.categoryAffinity[category] =
    (profile.categoryAffinity[category] || 0) + 2;
  saveGgAiLearningProfile(profile);
}

function buildCompactPatternLabel(
  query: string,
  category?: string,
  priceRange?: GgLearnedPriceRange,
  lang: GgLearnedLanguage = 'en-IN'
): string {
  if (category && priceRange && priceRange !== 'ALL') {
    const cap =
      priceRange === 'under_299'
        ? '₹299'
        : priceRange === '300_599'
        ? '₹599'
        : priceRange === '600_999'
        ? '₹999'
        : '₹1000+';
    if (lang === 'bn-IN') return `${category} (${cap})`;
    if (lang === 'hi-IN') return `${category} (${cap})`;
    return `${category} under ${cap}`;
  }
  if (category) return category;
  return query.length > 22 ? `${query.slice(0, 20)}...` : query;
}

export function getAdaptiveQuickPrompts(
  lang: GgLearnedLanguage,
  profile: GgAiLearningProfile = readGgAiLearningProfile()
): ReadonlyArray<{ label: string; query: string }> {
  const basePrompts: Record<
    string,
    ReadonlyArray<{ label: string; query: string }>
  > = {
    'en-IN': [
      { label: 'Hi!', query: 'Hi' },
      { label: 'Products', query: 'What products are available?' },
      { label: 'How to Buy', query: 'How do I buy a product?' },
      { label: 'Delivery', query: 'How many days does delivery take?' },
      { label: 'GG PASS', query: 'What is GG PASS membership?' },
    ],
    'hi-IN': [
      { label: 'नमस्ते!', query: 'नमस्ते' },
      { label: 'प्रोडक्ट्स', query: 'यहाँ कौन-कौन से प्रोडक्ट उपलब्ध हैं?' },
      { label: 'कैसे खरीदें', query: 'प्रोडक्ट खरीदने के लिए क्या करना होगा?' },
      { label: 'डिलीवरी', query: 'प्रोडक्ट कितने दिन में डिलीवर होता है?' },
      { label: 'GG PASS', query: 'GG PASS क्या है?' },
    ],
    'bn-IN': [
      { label: 'নমস্কার!', query: 'নমস্কার' },
      { label: 'কী কী প্রোডাক্ট', query: 'এখানে কি কি প্রডাক্ট পাওয়া যায়?' },
      { label: 'কীভাবে কিনব', query: 'আমার প্রডাক্ট কিনতে কি কি করতে হবে?' },
      { label: 'ডেলিভারি সময়', query: 'প্রডাক্ট কত দিনের ভিতর ডেলিভারি হয়?' },
      { label: '৮ দিন এক্সচেঞ্জ', query: 'এক্সচেঞ্জ পলিসি কী?' },
    ],
    'as-IN': [
      { label: 'নমস্কাৰ!', query: 'নমস্কাৰ' },
      { label: 'সামগ্ৰীসমূহ', query: 'ইয়াত কি কি সামগ্ৰী পোৱা যায়?' },
      { label: 'কেনেকৈ কিনিম', query: 'সামগ্ৰী কেনেকৈ অৰ্ডাৰ কৰিম?' },
      { label: 'ডেলিভাৰী', query: 'ডেলিভাৰী কিমান দিনত হয়?' },
    ],
    'gu-IN': [
      { label: 'નમસ્તે!', query: 'નમસ્તે' },
      { label: 'પ્રોડક્ટ્સ', query: 'અહીં કઈ કઈ પ્રોડક્ટ્સ ઉપલબ્ધ છે?' },
      { label: 'કેવી રીતે ખરીદવું', query: 'પ્રોડક્ટ કેવી રીતે ઓર્ડર કરવી?' },
      { label: 'ડિલિવરી', query: 'ડિલિવરી કેટલા દિવસમાં થાય છે?' },
    ],
    'kn-IN': [
      { label: 'ನಮಸ್ಕಾರ!', query: 'ನಮಸ್ಕಾರ' },
      { label: 'ಉತ್ಪನ್ನಗಳು', query: 'ಇಲ್ಲಿ ಯಾವ ಉತ್ಪನ್ನಗಳು ಲಭ್ಯವಿವೆ?' },
      { label: 'ಹೇಗೆ ಖರೀದಿಸುವುದು', query: 'ಉತ್ಪನ್ನವನ್ನು ಹೇಗೆ ಆರ್ਡರ್ ಮಾಡುವುದು?' },
      { label: 'ಡೆಲಿವರಿ', query: 'ಡೆಲಿವರಿ ಎಷ್ಟು ದಿನಗಳಲ್ಲಿ ಆಗುತ್ತದೆ?' },
    ],
    'ml-IN': [
      { label: 'നമസ്കാരം!', query: 'നമസ്കാരം' },
      { label: 'ഉൽപ്പന്നങ്ങൾ', query: 'ഇവിടെ എന്തെല്ലാം ഉൽപ്പന്നങ്ങൾ ലഭ്യമാണ്?' },
      { label: 'എങ്ങനെ വാങ്ങാം', query: 'ഉൽപ്പന്നം എങ്ങനെ ഓർഡർ ചെയ്യാം?' },
      { label: 'ഡെലിവറി', query: 'ഡെലിവറി എത്ര ദിവസത്തിനുള്ളിൽ കിട്ടും?' },
    ],
    'mr-IN': [
      { label: 'नमस्कार!', query: 'नमस्कार' },
      { label: 'प्रॉडक्ट्स', query: 'येथे कोणकोणती उत्पादने उपलब्ध आहेत?' },
      { label: 'कसे खरेदी करावे', query: 'प्रॉडक्ट कसे ऑर्डर करायचे?' },
      { label: 'डिलिव्हरी', query: 'डिलिव्हरी किती दिवसांत होते?' },
    ],
    'ne-NP': [
      { label: 'नमस्ते!', query: 'नमस्ते' },
      { label: 'उत्पादनहरू', query: 'यहाँ के के सामानहरू उपलब्ध छन्?' },
      { label: 'कसरी किन्ने', query: 'सामान कसरी अर्डर गर्ने?' },
      { label: 'डेलिभरी', query: 'डेलिभरी कति दिनमा हुन्छ?' },
    ],
    'or-IN': [
      { label: 'ନମସ୍କାର!', query: 'ନମସ୍କାର' },
      { label: 'ପ୍ରଡକ୍ଟସ୍', query: 'ଏଠାରେ କଣ କଣ ପ୍ରଡକ୍ଟ ମିଳେ?' },
      { label: 'କିପରି କିଣିବେ', query: 'ପ୍ରଡକ୍ଟ କିପରି ଅର୍ଡର କରିବି?' },
      { label: 'ଡେଲିଭରି', query: 'ଡେଲିଭରି କେତେ ଦିନରେ ହେବ?' },
    ],
    'pa-IN': [
      { label: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ!', query: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ' },
      { label: 'ਪ੍ਰੋਡਕਟਸ', query: 'ਇੱਥੇ ਕਿਹੜੇ ਕਿਹੜੇ ਪ੍ਰੋਡਕਟ ਮਿਲਦੇ ਹਨ?' },
      { label: 'ਕਿਵੇਂ ਖਰੀਦਣਾ', query: 'ਪ੍ਰੋਡਕਟ ਕਿਵੇਂ ਆਰਡਰ ਕਰਨਾ ਹੈ?' },
      { label: 'ਡਿਲੀਵਰੀ', query: 'ਡਿਲੀਵਰੀ ਕਿੰਨੇ ਦਿਨਾਂ ਵਿੱਚ ਹੁੰਦੀ ਹੈ?' },
    ],
    'ta-IN': [
      { label: 'வணக்கம்!', query: 'வணக்கம்' },
      { label: 'பொருட்கள்', query: 'இங்கே என்னென்ன பொருட்கள் கிடைக்கும்?' },
      { label: 'வாங்குவது எப்படி', query: 'பொருட்களை எப்படி ஆர்டர் செய்வது?' },
      { label: 'டெலிவரி', query: 'டெலிவரி எத்தனை நாட்களில் கிடைக்கும்?' },
    ],
    'te-IN': [
      { label: 'నమస్కారం!', query: 'నమస్కారం' },
      { label: 'ఉత్పత్తులు', query: 'ఇక్కడ ఏమేమి ప్రొడక్ట్స్ లభిస్తాయి?' },
      { label: 'ఎలా కొనాలి', query: 'ప్రొడక్ట్ ఎలా ఆర్డర్ చేయాలి?' },
      { label: 'డెలివరీ', query: 'డెలివరీ ఎన్ని రోజుల్లో వస్తుంది?' },
    ],
    'ur-IN': [
      { label: 'السلام علیکم!', query: 'السلام علیکم' },
      { label: 'پروڈکٹس', query: 'یہاں کون کون سی چیزیں دستیاب ہیں؟' },
      { label: 'خریداری کا طریقہ', query: 'آرڈر کیسے کرنا ہے؟' },
      { label: 'ڈیلیوری', query: 'ڈیلیوری کتنے دنوں میں ہوتی ہے؟' },
    ],
  };

  // Add top 2 learned category/frequent patterns matching active language
  const learnedChips = Object.values(profile.frequentPatterns)
    .filter((p) => p.count >= 2 && p.lang === lang)
    .sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt)
    .slice(0, 2)
    .map((p) => ({ label: p.label, query: p.query }));

  if (learnedChips.length === 0) {
    const topCats = Object.entries(profile.categoryAffinity)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 1)
      .map(([cat]) => ({ label: cat, query: `Show me ${cat}` }));
    if (topCats.length > 0) {
      learnedChips.push(...topCats);
    } else if (lang === 'bn-IN') {
      learnedChips.push({ label: 'লাল শাড়ি', query: 'লাল শাড়ি দেখাও' });
    } else if (lang === 'hi-IN') {
      learnedChips.push({ label: 'लाल साड़ी', query: 'लाल साड़ी दिखाओ' });
    } else if (lang === 'en-IN') {
      learnedChips.push({ label: 'Red Saree', query: 'Red silk saree' });
    }
  }

  const defaults = basePrompts[lang] || basePrompts['en-IN'];
  const merged = [defaults[0], ...learnedChips, ...defaults.slice(1)];
  const seen = new Set<string>();
  return merged.filter((item) => {
    const k = item.label.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 6);
}

export function analyzeUserTone(rawText: string): GgUserTone {
  const lower = String(rawText || '').toLowerCase();
  if (
    /\b(damaged|broken|defective|wrong item|worst|bad quality|complaint|not working|late|never arrived)\b/i.test(
      lower
    ) ||
    /(খারাপ|নষ্ট|ভাঙা|ভুল প্রোডাক্ট|দেরি|অভিযোগ|खराब|टूटा|गलत|शिकायत|देर)/i.test(lower)
  ) {
    return 'frustrated';
  }
  if (
    /\b(urgent|urgently|asap|today|tonight|tomorrow|fast delivery|quick|hurry|wedding tomorrow)\b/i.test(
      lower
    ) ||
    /(জরুরি|তাড়াতাড়ি|এখনই|আজকেই|কালকে|जल्दी|अर्जेंट|तुरंत|आज ही|कल)/i.test(lower)
  ) {
    return 'urgent';
  }
  if (
    /\b(cheap|cheaper|cheapest|budget|low price|affordable|economical|save|best price|lowest)\b/i.test(
      lower
    ) ||
    /(সস্তা|কম দাম|কম দামে|বাজেট|কম টাকা|सस्ता|कम दाम|कम कीमत|बजट)/i.test(lower)
  ) {
    return 'price_sensitive';
  }
  if (
    /\b(confused|not sure|which one|help me choose|suggest|recommend|what should i|gift for)\b/i.test(
      lower
    ) ||
    /(বুঝতে পারছি না|কোনটা নেব|কী নেব|সাজেস্ট|বলো তো|কোনটা ভালো|समझ नहीं|कौन सा लूं|सजेस्ट)/i.test(
      lower
    )
  ) {
    return 'confused';
  }
  if (
    /\b(just looking|browsing|trending|new arrival|popular|what's new|show something)\b/i.test(
      lower
    ) ||
    /(ঘুরে দেখছি|নতুন কী|ট্রেন্ডিং|নতুন কালেকশন|দেখি|नया क्या|ट्रेंडिंग|बस देख)/i.test(lower)
  ) {
    return 'browsing';
  }
  return 'casual';
}
