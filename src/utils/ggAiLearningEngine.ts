export type GgLearnedLanguage = 'en-IN' | 'hi-IN' | 'bn-IN';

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
    return {
      version: 1,
      totalInteractions: Number(parsed.totalInteractions) || 0,
      languageCounts: {
        'en-IN': Number(parsed.languageCounts?.['en-IN']) || 0,
        'hi-IN': Number(parsed.languageCounts?.['hi-IN']) || 0,
        'bn-IN': Number(parsed.languageCounts?.['bn-IN']) || 0,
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
    GgLearnedLanguage,
    ReadonlyArray<{ label: string; query: string }>
  > = {
    'en-IN': [
      { label: 'Hi!', query: 'Hi' },
      { label: 'Categories', query: 'What categories are available on glamourgalleria.top?' },
      { label: 'GG PASS', query: 'What is GG PASS membership?' },
      { label: '8-Day Exchange', query: 'What is your exchange policy?' },
      { label: 'Today Offers', query: 'Show discount offers' },
    ],
    'hi-IN': [
      { label: 'नमस्ते!', query: 'नमस्ते' },
      { label: 'कैटेगरी', query: 'इस वेबसाइट में कौन सी कैटेगरी हैं?' },
      { label: 'GG PASS', query: 'GG PASS क्या है?' },
      { label: '8-दिन एक्सचेंज', query: 'एक्सचेंज पॉलिसी क्या है?' },
      { label: 'आज के ऑफ़र', query: 'डिस्काउंट ऑफ़र दिखाओ' },
    ],
    'bn-IN': [
      { label: 'নমস্কার!', query: 'নমস্কার' },
      { label: 'কী কী ক্যাটাগরি', query: 'এই ওয়েবসাইটে কী কী ক্যাটাগরি পাওয়া যায়?' },
      { label: 'GG PASS', query: 'GG PASS কী?' },
      { label: '৮ দিন এক্সচেঞ্জ', query: 'এক্সচেঞ্জ পলিসি কী?' },
      { label: 'আজকের অফার', query: 'ডিসকাউন্ট অফার দেখাও' },
    ],
  };

  // Add top 2 learned category/frequent patterns at the front (right after greeting)
  const learnedChips = Object.values(profile.frequentPatterns)
    .filter((p) => p.count >= 2 && (p.lang === lang || lang === 'en-IN'))
    .sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt)
    .slice(0, 2)
    .map((p) => ({ label: p.label, query: p.query }));

  // If no repeated patterns yet, fall back to top affinity category or classic saree quick prompt
  if (learnedChips.length === 0) {
    const topCats = Object.entries(profile.categoryAffinity)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 1)
      .map(([cat]) => ({ label: cat, query: `Show me ${cat}` }));
    if (topCats.length > 0) {
      learnedChips.push(...topCats);
    } else {
      learnedChips.push(
        lang === 'bn-IN'
          ? { label: 'লাল শাড়ি', query: 'লাল শাড়ি দেখাও' }
          : lang === 'hi-IN'
          ? { label: 'लाल साड़ी', query: 'लाल साड़ी दिखाओ' }
          : { label: 'Red Saree', query: 'Red silk saree' }
      );
    }
  }

  const defaults = basePrompts[lang];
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
