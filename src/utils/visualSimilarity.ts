import { inferProductAudience, matchesProductSubCategory } from './calculations';
import { scoreProductSearchMatch } from './smartDiscovery';

export interface VisualComparableProduct {
  id: string;
  catalogProductId?: string;
  productNumber?: string;
  name: string;
  category: string;
  subCategory?: string;
  audience?: string;
  price: number;
  originalPrice?: number;
  size?: string;
  color?: string;
  isGold?: boolean;
  imageDataUrl?: string;
  imageDataUrls?: string[];
  description?: string;
}

export const VISUAL_SIMILARITY_COLOR_BINS = [
  'red',
  'maroon',
  'orange',
  'brown',
  'gold',
  'yellow',
  'green',
  'navy',
  'blue',
  'purple',
  'pink',
  'neutral',
] as const;

export interface VisualSignature {
  hueHistogram: number[]; // length 12, sums to ~1
  avgRgb: [number, number, number];
  avgLuminance: number; // 0..1
  contrast: number; // 0..0.5
  edgeDensity: number; // 0..1
  aspectRatio: number; // width/height
  dominantColors: string[];
}

export interface VisualQueryProfile {
  category: string;
  subCategory: string;
  productType?: string;
  audience?: string;
  primaryColor?: string;
  secondaryColors?: string[];
  colors: string[];
  material?: string;
  keywords: string[];
  pattern?: string;
  style?: string;
  brightness?: string;
  isGold: boolean;
  confidence?: 'high' | 'medium' | 'low';
  signature?: VisualSignature | null;
}

export const VISUAL_SIMILARITY_PRIMARY_THRESHOLD = 52;
export const VISUAL_SIMILARITY_FALLBACK_THRESHOLD = 46;

const COLOR_ALIAS_GROUPS: Record<string, string[]> = {
  pink: ['pink', 'rose', 'magenta', 'fuchsia', 'blush', 'peach', 'coral', 'rani', 'baby pink', 'hot pink'],
  red: ['red', 'crimson', 'scarlet', 'vermilion', 'ruby', 'sindoor', 'cherry'],
  maroon: ['maroon', 'wine', 'burgundy', 'oxblood', 'maroon red', 'dark red', 'plum'],
  orange: ['orange', 'coral', 'tangerine', 'peach', 'rust', 'terracotta', 'saffron'],
  brown: ['brown', 'tan', 'camel', 'khaki', 'bronze', 'copper', 'coffee', 'chocolate', 'mocha', 'beige', 'taupe'],
  gold: ['gold', 'golden', 'champagne', 'amber', 'mustard', 'zari', 'antique gold', 'rose gold'],
  yellow: ['yellow', 'lemon', 'mustard', 'haldi', 'sunshine', 'cream'],
  green: ['green', 'emerald', 'mint', 'olive', 'mehendi', 'sage', 'pista', 'bottle green', 'teal', 'rama'],
  navy: ['navy', 'indigo', 'midnight', 'navy blue', 'royal blue', 'dark blue'],
  blue: ['blue', 'sky', 'cyan', 'turquoise', 'teal', 'cobalt', 'denim', 'aqua', 'ice blue'],
  purple: ['purple', 'violet', 'lavender', 'lilac', 'plum', 'mauve', 'jamuni'],
  white: ['white', 'ivory', 'cream', 'off-white', 'pearl', 'silver', 'milky'],
  black: ['black', 'charcoal', 'jet', 'ebony', 'graphite'],
  grey: ['grey', 'gray', 'silver', 'ash', 'charcoal', 'slate'],
  beige: ['beige', 'cream', 'ivory', 'sand', 'nude', 'champagne', 'fawn', 'khaki'],
  silver: ['silver', 'metallic', 'grey', 'gray', 'chrome', 'rhodium'],
  multicolor: ['multi', 'multicolor', 'rainbow', 'floral', 'printed', 'assorted'],
};

// Equivalent category groups treated as Tier-1 exact matches across storefront/men/women naming
const CATEGORY_EQUIVALENT_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ['Shoes', 'Footwear'],
  ['Cosmetics', 'Cosmetics & Beauty Products', 'Cosmetics & Makeup'],
  ["Women's Jewellery", 'Fashion & Jewellery'],
  ["Women's Innerwear", 'Innerwear & Essentials'],
  ['Bags & Wallets', 'Bags & Handbags'],
  ['Perfumes & Fragrances', "Men's Perfumes & Grooming"],
];

const EQUIVALENT_CATEGORY_LOOKUP = new Map<string, Set<string>>();
for (const group of CATEGORY_EQUIVALENT_GROUPS) {
  const lowerSet = new Set(group.map((g) => g.toLowerCase()));
  for (const name of lowerSet) {
    EQUIVALENT_CATEGORY_LOOKUP.set(name, lowerSet);
  }
}

const RELATED_CATEGORY_AFFINITY: Array<[string, string, number]> = [
  // Women's ethnic & clothing
  ['Saree', 'Bridal & Ethnic Wear', 0.72],
  ['Saree', "Women's Clothing", 0.58],
  ['Kurti', "Women's Clothing", 0.74],
  ['Kurti', 'Bridal & Ethnic Wear', 0.64],
  ['Kurti', 'Top', 0.56],
  ['Kurti', "Men's Ethnic / Kurta", 0.48],
  ["Women's Clothing", 'Top', 0.68],
  ["Women's Clothing", 'Bottom Wear', 0.62],
  ["Women's Clothing", 'Bridal & Ethnic Wear', 0.68],
  ["Women's Clothing", 'Nightwear & Loungewear', 0.56],
  ["Women's Clothing", 'Winter Collection', 0.54],
  ["Women's Clothing", 'Maternity & Nursing', 0.54],
  ["Women's Clothing", 'Activewear & Sportswear', 0.5],
  ['Top', 'T-Shirts', 0.62],
  ['Top', 'Shirts', 0.6],
  ['Bottom Wear', 'Trouser', 0.64],
  ['Bottom Wear', 'Full Pant', 0.64],
  ['Bottom Wear', 'Jeans', 0.62],
  ['Bottom Wear', 'Half Pant', 0.56],

  // Winter wear across Women / Men / Unisex
  ['Winter Collection', 'Jacket', 0.85],
  ['Winter Collection', 'Sweater', 0.85],
  ['Jacket', 'Sweater', 0.62],

  // Men's & Unisex clothing
  ['Shirts', 'T-Shirts', 0.66],
  ['Shirts', "Men's Ethnic / Kurta", 0.56],
  ['Trouser', 'Full Pant', 0.8],
  ['Trouser', 'Jeans', 0.72],
  ['Full Pant', 'Jeans', 0.74],
  ['Half Pant', 'Full Pant', 0.62],
  ['Half Pant', 'Activewear & Sportswear', 0.58],

  // Beauty, Skincare, Hair & Fragrance
  ['Cosmetics', 'Skincare', 0.62],
  ['Cosmetics & Beauty Products', 'Skincare', 0.62],
  ['Cosmetics & Beauty Products', 'Hair Care & Styling', 0.54],
  ['Cosmetics & Beauty Products', 'Personal Care & Hygiene', 0.5],
  ['Skincare', 'Personal Care & Hygiene', 0.58],
  ['Skincare', 'Hair Care & Styling', 0.54],
  ['Perfumes & Fragrances', 'Cosmetics & Beauty Products', 0.48],

  // Jewellery, Watches, Bags & Accessories
  ["Women's Jewellery", 'Bridal & Ethnic Wear', 0.62],
  ["Women's Jewellery", 'Fashion Accessories', 0.64],
  ["Women's Jewellery", 'Watches & Accessories', 0.54],
  ['Fashion Accessories', 'Watches & Accessories', 0.76],
  ['Fashion Accessories', 'Sunglasses & Eyewear', 0.74],
  ['Fashion Accessories', 'Caps & Hats', 0.68],
  ['Fashion Accessories', 'Bags & Wallets', 0.64],
  ['Bags & Wallets', 'Bags & Backpacks', 0.78],
  ['Bags & Wallets', 'Bags & Handbags', 0.92],
  ['Bags & Backpacks', 'Bags & Handbags', 0.76],
  ["Women's Innerwear", 'Nightwear & Loungewear', 0.6],
  ['Nightwear & Loungewear', 'Activewear & Sportswear', 0.52],
];

const RELATED_CATEGORY_MAP = new Map<string, number>();
for (const [a, b, score] of RELATED_CATEGORY_AFFINITY) {
  RELATED_CATEGORY_MAP.set(`${a.toLowerCase()}::${b.toLowerCase()}`, score);
  RELATED_CATEGORY_MAP.set(`${b.toLowerCase()}::${a.toLowerCase()}`, score);
}

export type VisualCategoryTier = 'exact' | 'related' | 'mismatch';

export function areCategoriesEquivalent(catA?: string, catB?: string): boolean {
  const a = String(catA || '').trim().toLowerCase();
  const b = String(catB || '').trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const groupA = EQUIVALENT_CATEGORY_LOOKUP.get(a);
  return Boolean(groupA && groupA.has(b));
}

export function getVisualCategoryTier(
  queryCat?: string,
  itemCat?: string
): VisualCategoryTier {
  const q = String(queryCat || '').trim();
  const it = String(itemCat || '').trim();
  if (!q || !it) return 'related';
  if (areCategoriesEquivalent(q, it)) return 'exact';

  const directAffinity =
    RELATED_CATEGORY_MAP.get(`${q.toLowerCase()}::${it.toLowerCase()}`) || 0;
  if (directAffinity > 0) return 'related';

  // Check via equivalent names (e.g. Footwear vs Winter Collection or Boots)
  const qGroup = EQUIVALENT_CATEGORY_LOOKUP.get(q.toLowerCase());
  const itGroup = EQUIVALENT_CATEGORY_LOOKUP.get(it.toLowerCase());
  const qNames = qGroup ? Array.from(qGroup) : [q.toLowerCase()];
  const itNames = itGroup ? Array.from(itGroup) : [it.toLowerCase()];
  for (const qa of qNames) {
    for (const ib of itNames) {
      if ((RELATED_CATEGORY_MAP.get(`${qa}::${ib}`) || 0) > 0) {
        return 'related';
      }
    }
  }

  return 'mismatch';
}

export function isVisualCategoryCandidate(
  queryCat?: string,
  itemCat?: string
): boolean {
  if (!queryCat || !queryCat.trim()) return true;
  return getVisualCategoryTier(queryCat, itemCat) !== 'mismatch';
}

export function classifyHueColorBin(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  if (l < 0.16) return 'black';
  if (l > 0.88 && d < 0.12) return 'white';
  if (d < 0.11) return 'grey';

  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) * 60;
  } else {
    h = ((rn - gn) / d + 4) * 60;
  }

  if (h < 15 || h >= 345) return l < 0.36 ? 'maroon' : 'red';
  if (h >= 15 && h < 36) return l < 0.4 ? 'brown' : 'orange';
  if (h >= 36 && h < 58) return l < 0.56 ? 'gold' : 'yellow';
  if (h >= 58 && h < 162) return 'green';
  if (h >= 162 && h < 252) return l < 0.35 ? 'navy' : 'blue';
  if (h >= 252 && h < 296) return 'purple';
  return 'pink';
}

function mapColorLabelToBinIndex(label: string): number {
  if (label === 'black' || label === 'white' || label === 'grey') {
    return VISUAL_SIMILARITY_COLOR_BINS.length - 1;
  }
  const idx = VISUAL_SIMILARITY_COLOR_BINS.indexOf(
    label as (typeof VISUAL_SIMILARITY_COLOR_BINS)[number]
  );
  return idx >= 0 ? idx : VISUAL_SIMILARITY_COLOR_BINS.length - 1;
}

export function extractVisualSignatureFromCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): VisualSignature | null {
  if (width <= 2 || height <= 2) return null;
  try {
    const imgData = ctx.getImageData(0, 0, width, height).data;
    const binCounts = new Array<number>(VISUAL_SIMILARITY_COLOR_BINS.length).fill(0);
    const labelCounts = new Map<string, number>();

    // Pass 1: Estimate outer-border background color (table/wall/studio backdrop)
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    let bgSamples = 0;
    const lumGrid = new Float32Array(width * height);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const a = imgData[i + 3];
        if (a < 128) continue;
        const r = imgData[i];
        const g = imgData[i + 1];
        const b = imgData[i + 2];
        lumGrid[y * width + x] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

        const isOuterBorder =
          x < width * 0.1 ||
          x > width * 0.9 ||
          y < height * 0.1 ||
          y > height * 0.9;
        if (isOuterBorder) {
          bgR += r;
          bgG += g;
          bgB += b;
          bgSamples += 1;
        }
      }
    }

    const avgBgR = bgSamples > 0 ? bgR / bgSamples : 255;
    const avgBgG = bgSamples > 0 ? bgG / bgSamples : 255;
    const avgBgB = bgSamples > 0 ? bgB / bgSamples : 255;

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumSum = 0;
    let lumSqSum = 0;
    let count = 0;

    // Pass 2: Weight central foreground product strongly and suppress background pixels
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const a = imgData[i + 3];
        if (a < 128) continue;
        const r = imgData[i];
        const g = imgData[i + 1];
        const b = imgData[i + 2];
        const lum = lumGrid[y * width + x];

        const inCore =
          x >= width * 0.2 &&
          x <= width * 0.8 &&
          y >= height * 0.18 &&
          y <= height * 0.82;
        const inMid =
          x >= width * 0.12 &&
          x <= width * 0.88 &&
          y >= height * 0.1 &&
          y <= height * 0.9;

        // Suppress white studio backdrop on edges
        if (!inCore && lum > 0.92) continue;

        // Suppress pixels outside core that closely match estimated outer-border background
        const bgDist = Math.sqrt(
          (r - avgBgR) * (r - avgBgR) +
            (g - avgBgG) * (g - avgBgG) +
            (b - avgBgB) * (b - avgBgB)
        );
        if (!inMid && bgSamples >= 12 && bgDist < 36) continue;

        let weight = inCore ? 3 : inMid ? 1.5 : 0.4;
        if (!inCore && bgSamples >= 12 && bgDist < 38) {
          weight = 0.25;
        }

        const colorName = classifyHueColorBin(r, g, b);
        const binIdx = mapColorLabelToBinIndex(colorName);
        binCounts[binIdx] += weight;
        labelCounts.set(colorName, (labelCounts.get(colorName) || 0) + weight);

        rSum += r * weight;
        gSum += g * weight;
        bSum += b * weight;
        lumSum += lum * weight;
        lumSqSum += lum * lum * weight;
        count += weight;
      }
    }

    if (count === 0) return null;

    const totalHist = binCounts.reduce((s, v) => s + v, 0) || 1;
    const hueHistogram = binCounts.map((v) => Number((v / totalHist).toFixed(4)));

    const avgLum = lumSum / count;
    const variance = Math.max(0, lumSqSum / count - avgLum * avgLum);
    const contrast = Math.min(0.5, Math.sqrt(variance));

    // Edge/pattern complexity inside central foreground region
    let edgeSum = 0;
    let edgeSamples = 0;
    const xStart = Math.max(1, Math.floor(width * 0.2));
    const xEnd = Math.min(width - 1, Math.ceil(width * 0.8));
    const yStart = Math.max(1, Math.floor(height * 0.18));
    const yEnd = Math.min(height - 1, Math.ceil(height * 0.82));

    for (let y = yStart; y < yEnd; y += 1) {
      for (let x = xStart; x < xEnd; x += 1) {
        const c = lumGrid[y * width + x];
        const dx = Math.abs(c - lumGrid[y * width + (x - 1)]);
        const dy = Math.abs(c - lumGrid[(y - 1) * width + x]);
        edgeSum += Math.min(1, (dx + dy) * 2.2);
        edgeSamples += 1;
      }
    }

    const dominantColors = Array.from(labelCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 4);

    return {
      hueHistogram,
      avgRgb: [
        Math.round(rSum / count),
        Math.round(gSum / count),
        Math.round(bSum / count),
      ],
      avgLuminance: Number(avgLum.toFixed(4)),
      contrast: Number(contrast.toFixed(4)),
      edgeDensity: Number((edgeSamples > 0 ? edgeSum / edgeSamples : 0).toFixed(4)),
      aspectRatio: Number(Math.max(0.3, Math.min(3, width / Math.max(1, height))).toFixed(3)),
      dominantColors,
    };
  } catch {
    return null;
  }
}

export function toVisualCompareUrl(rawUrl?: string): string {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  if (url.startsWith('data:image/')) return url;
  if (
    /^https?:\/\/res\.cloudinary\.com\//i.test(url) &&
    url.includes('/image/upload/')
  ) {
    return url.replace(
      '/image/upload/',
      '/image/upload/w_64,h_64,c_limit,f_jpg,q_auto/'
    );
  }
  return url;
}

const imageSignatureCache = new Map<string, VisualSignature | null>();

export async function extractImageVisualSignatureFromUrl(
  rawUrl: string,
  timeoutMs = 2400
): Promise<VisualSignature | null> {
  const compareUrl = toVisualCompareUrl(rawUrl);
  if (!compareUrl) return null;
  if (imageSignatureCache.has(compareUrl)) {
    return imageSignatureCache.get(compareUrl) ?? null;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    let settled = false;

    const finish = (sig: VisualSignature | null) => {
      if (settled) return;
      settled = true;
      imageSignatureCache.set(compareUrl, sig);
      resolve(sig);
    };

    const timeout = window.setTimeout(() => finish(null), timeoutMs);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const maxSide = 48;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(8, Math.round((img.width || 48) * scale));
        const targetH = Math.max(8, Math.round((img.height || 48) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        finish(extractVisualSignatureFromCanvas(ctx, targetW, targetH));
      } catch {
        finish(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      finish(null);
    };

    img.src = compareUrl;
  });
}

export async function loadCatalogVisualSignatures(
  items: VisualComparableProduct[],
  signal?: { cancelled: boolean },
  options?: { maxItems?: number; timeoutMs?: number; concurrency?: number }
): Promise<Map<string, VisualSignature>> {
  const result = new Map<string, VisualSignature>();
  const maxItems = Math.max(1, options?.maxItems ?? 48);
  const timeoutMs = Math.max(800, options?.timeoutMs ?? 2400);
  const concurrency = Math.max(2, options?.concurrency ?? 8);

  const targets = items
    .filter((it) => Boolean(it.imageDataUrl || it.imageDataUrls?.[0]))
    .slice(0, maxItems);
  let cursor = 0;

  const workers = Array.from(
    { length: Math.min(concurrency, targets.length) },
    async () => {
      while (!signal?.cancelled) {
        const idx = cursor;
        cursor += 1;
        if (idx >= targets.length) break;
        const item = targets[idx];
        const primaryUrl = item.imageDataUrl || item.imageDataUrls?.[0] || '';
        if (!primaryUrl) continue;
        const sig = await extractImageVisualSignatureFromUrl(primaryUrl, timeoutMs);
        if (sig) {
          result.set(item.id, sig);
        }
      }
    }
  );

  await Promise.all(workers);
  return result;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA <= 0 || magB <= 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(magA) * Math.sqrt(magB))));
}

export function computeImageSignatureSimilarity(
  a: VisualSignature,
  b: VisualSignature
): number {
  const histSim = cosineSimilarity(a.hueHistogram, b.hueHistogram);
  const dr = a.avgRgb[0] - b.avgRgb[0];
  const dg = a.avgRgb[1] - b.avgRgb[1];
  const db = a.avgRgb[2] - b.avgRgb[2];
  const rgbDist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.673;
  const rgbSim = Math.max(0, 1 - rgbDist * 1.15);

  const lumSim = Math.max(0, 1 - Math.abs(a.avgLuminance - b.avgLuminance) * 1.4);
  const edgeSim = Math.max(0, 1 - Math.abs(a.edgeDensity - b.edgeDensity) * 1.8);
  const aspectRatioDiff =
    Math.abs(a.aspectRatio - b.aspectRatio) /
    Math.max(0.5, Math.max(a.aspectRatio, b.aspectRatio));
  const aspectSim = Math.max(0, 1 - aspectRatioDiff * 1.1);

  const colorPaletteSim = 0.68 * histSim + 0.32 * rgbSim;
  const structureToneSim = 0.4 * lumSim + 0.38 * edgeSim + 0.22 * aspectSim;
  return Math.max(0, Math.min(1, 0.68 * colorPaletteSim + 0.32 * structureToneSim));
}

function getColorTermMatchScore(
  colorTerm: string,
  itemHaystack: string,
  sigColors: string[]
): number {
  const qc = colorTerm.trim().toLowerCase();
  if (!qc) return 0;
  if (itemHaystack.includes(qc)) return 1;
  if (sigColors[0] === qc) return 0.92;
  if (sigColors.includes(qc)) return 0.78;
  const aliases = COLOR_ALIAS_GROUPS[qc] || [];
  if (aliases.some((alias) => itemHaystack.includes(alias))) {
    return 0.78;
  }
  if (aliases.some((alias) => sigColors.includes(alias))) {
    return 0.65;
  }
  return 0;
}

function computeSemanticColorSimilarity(
  query: VisualQueryProfile,
  item: VisualComparableProduct,
  productSig?: VisualSignature | null
): { score: number; primaryMatched: boolean; contradictoryColor: boolean; matchedColor: string } {
  const itemColorText = String(item.color || '').trim().toLowerCase();
  const haystack = `${itemColorText} ${item.name || ''} ${item.description || ''}`.toLowerCase();
  const sigColors = (productSig?.dominantColors || []).map((c) => c.toLowerCase());

  const primaryColor = String(query.primaryColor || query.colors[0] || '')
    .trim()
    .toLowerCase();
  const secondaryList = Array.from(
    new Set(
      [...(query.secondaryColors || []), ...query.colors]
        .map((c) => c.trim().toLowerCase())
        .filter((c) => Boolean(c) && c !== primaryColor)
    )
  ).slice(0, 4);

  if (!primaryColor && secondaryList.length === 0) {
    return { score: 0, primaryMatched: false, contradictoryColor: false, matchedColor: '' };
  }

  const primaryScore = primaryColor
    ? getColorTermMatchScore(primaryColor, haystack, sigColors)
    : 0;

  let secondaryBest = 0;
  let secondaryAvg = 0;
  if (secondaryList.length > 0) {
    let sum = 0;
    for (const sc of secondaryList) {
      const s = getColorTermMatchScore(sc, haystack, sigColors);
      secondaryBest = Math.max(secondaryBest, s);
      sum += s;
    }
    secondaryAvg = sum / secondaryList.length;
  }

  const combined = primaryColor
    ? secondaryList.length > 0
      ? 0.72 * primaryScore + 0.28 * (0.65 * secondaryBest + 0.35 * secondaryAvg)
      : primaryScore
    : 0.65 * secondaryBest + 0.35 * secondaryAvg;

  // Detect explicit contradiction if product explicitly declares a different color field
  let contradictoryColor = false;
  if (primaryColor && itemColorText && primaryScore === 0 && secondaryBest === 0) {
    const knownColorWords = Object.keys(COLOR_ALIAS_GROUPS);
    const declaresKnownColor = knownColorWords.some((c) => itemColorText.includes(c));
    if (declaresKnownColor) {
      contradictoryColor = true;
    }
  }

  return {
    score: Math.max(0, Math.min(1, combined)),
    primaryMatched: primaryScore >= 0.65,
    contradictoryColor,
    matchedColor: primaryScore >= 0.65 ? primaryColor : '',
  };
}

function computeCategorySimilarity(
  query: VisualQueryProfile,
  item: VisualComparableProduct
): { score: number; tier: VisualCategoryTier } {
  const cleanCat = query.category.trim();
  const itemCat = String(item.category || '').trim();
  if (!cleanCat || !itemCat) {
    return { score: 0, tier: 'related' };
  }

  const tier = getVisualCategoryTier(cleanCat, itemCat);
  if (tier === 'exact') {
    if (query.subCategory && matchesProductSubCategory(item, query.subCategory)) {
      return { score: 1, tier: 'exact' };
    }
    if (query.productType) {
      const typeMatch = scoreProductSearchMatch(item, query.productType);
      if (typeMatch.matched && typeMatch.score >= 160) {
        return { score: 0.96, tier: 'exact' };
      }
    }
    return { score: 0.9, tier: 'exact' };
  }

  if (tier === 'related') {
    const qLower = cleanCat.toLowerCase();
    const itLower = itemCat.toLowerCase();
    let affinity = RELATED_CATEGORY_MAP.get(`${qLower}::${itLower}`) || 0;
    if (affinity === 0) {
      const qGroup = EQUIVALENT_CATEGORY_LOOKUP.get(qLower);
      const itGroup = EQUIVALENT_CATEGORY_LOOKUP.get(itLower);
      for (const qa of qGroup ? Array.from(qGroup) : [qLower]) {
        for (const ib of itGroup ? Array.from(itGroup) : [itLower]) {
          affinity = Math.max(affinity, RELATED_CATEGORY_MAP.get(`${qa}::${ib}`) || 0);
        }
      }
    }
    // Check if seller filed the exact subcategory/productType inside this related category
    if (query.subCategory && matchesProductSubCategory(item, query.subCategory)) {
      return { score: Math.max(affinity, 0.84), tier: 'related' };
    }
    return { score: affinity || 0.45, tier: 'related' };
  }

  // Last check: if query subCategory or productType appears directly in product title/subCategory
  // (e.g. a "Silk Saree" misfiled under a generic boutique category), lift slightly to related
  if (query.subCategory && matchesProductSubCategory(item, query.subCategory)) {
    return { score: 0.62, tier: 'related' };
  }

  return { score: 0, tier: 'mismatch' };
}

function computeKeywordStyleSimilarity(
  query: VisualQueryProfile,
  item: VisualComparableProduct
): number {
  const extraTokens = [query.material, query.pattern, query.style, query.productType]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter((v) => v.length >= 3);
  const terms = Array.from(
    new Set(
      [...extraTokens, ...query.keywords]
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length >= 2)
    )
  ).slice(0, 14);
  if (terms.length === 0) return 0;

  let hits = 0;
  let weightedSum = 0;
  for (const term of terms) {
    const res = scoreProductSearchMatch(item, term);
    if (res.matched) {
      hits += 1;
      weightedSum += Math.min(1, res.score / 220);
    }
  }
  if (hits === 0) return 0;
  const coverage = Math.min(1, hits / Math.min(3.5, terms.length));
  const avgStrength = weightedSum / hits;
  return Math.max(0, Math.min(1, 0.65 * coverage + 0.35 * avgStrength));
}

export interface VisualMatchResult {
  matched: boolean;
  similarityPct: number; // 0..100
  rankScore: number;
  categoryTier: VisualCategoryTier;
  matchedReasons: string[];
}

export function computeVisualSimilarityMatch(
  query: VisualQueryProfile,
  item: VisualComparableProduct,
  productSig?: VisualSignature | null
): VisualMatchResult {
  const { score: categorySim, tier: categoryTier } = computeCategorySimilarity(query, item);
  const colorRes = computeSemanticColorSimilarity(query, item, productSig);
  const styleKeywordSim = computeKeywordStyleSimilarity(query, item);

  const hasQueryCategory = Boolean(query.category && query.category.trim());

  // Hard category gate: reject completely unrelated categories when category is detected
  if (hasQueryCategory && categoryTier === 'mismatch') {
    return {
      matched: false,
      similarityPct: 0,
      rankScore: 0,
      categoryTier: 'mismatch',
      matchedReasons: [],
    };
  }

  const hasPixelComparison = Boolean(query.signature && productSig);
  const imagePixelSim =
    query.signature && productSig
      ? computeImageSignatureSimilarity(query.signature, productSig)
      : 0;

  let baseScore01 = 0;
  if (hasQueryCategory) {
    if (hasPixelComparison) {
      baseScore01 =
        0.34 * categorySim +
        0.28 * imagePixelSim +
        0.20 * colorRes.score +
        0.18 * styleKeywordSim;
    } else {
      baseScore01 =
        0.46 * categorySim +
        0.28 * colorRes.score +
        0.26 * styleKeywordSim;
    }
  } else {
    // Offline/no-category fallback mode: require strong color + pixel + keyword alignment
    baseScore01 = hasPixelComparison
      ? 0.45 * imagePixelSim + 0.33 * colorRes.score + 0.22 * styleKeywordSim
      : 0.56 * colorRes.score + 0.44 * styleKeywordSim;
  }

  let similarityPct = Math.round(baseScore01 * 100);

  if (query.isGold && item.isGold) {
    similarityPct += 8;
  }
  if (query.subCategory && matchesProductSubCategory(item, query.subCategory)) {
    similarityPct += 10;
  }
  if (colorRes.primaryMatched) {
    similarityPct += 6;
  } else if (colorRes.contradictoryColor) {
    similarityPct -= 9;
  }

  // Audience consistency nudge
  const queryAud = String(query.audience || '').trim().toLowerCase();
  if (queryAud === 'men' || queryAud === 'women') {
    const itemAud = inferProductAudience({
      audience: item.audience as 'Women' | 'Men' | 'Both / Unisex' | undefined,
      category: item.category,
    });
    if (itemAud === 'Both / Unisex') {
      similarityPct += 2;
    } else if (
      (queryAud === 'men' && itemAud === 'Men') ||
      (queryAud === 'women' && itemAud === 'Women')
    ) {
      similarityPct += 4;
    } else {
      similarityPct -= 14;
    }
  }

  similarityPct = Math.max(0, Math.min(100, similarityPct));

  // Strict tier prioritization & quality threshold
  let matched = false;
  if (hasQueryCategory) {
    if (categoryTier === 'exact') {
      matched = similarityPct >= VISUAL_SIMILARITY_PRIMARY_THRESHOLD;
    } else {
      // Related category needs non-category confirmation (color/style/visual similarity)
      const hasVisualConfirmation =
        colorRes.score >= 0.55 ||
        styleKeywordSim >= 0.42 ||
        (hasPixelComparison && imagePixelSim >= 0.62);
      matched =
        similarityPct >= VISUAL_SIMILARITY_PRIMARY_THRESHOLD + 2 &&
        hasVisualConfirmation;
    }
  } else {
    matched = similarityPct >= 60;
  }

  const tierPriorityBonus =
    categoryTier === 'exact' ? 12000 : categoryTier === 'related' ? 4000 : 0;
  const subCatBonus =
    query.subCategory && matchesProductSubCategory(item, query.subCategory) ? 350 : 0;

  const matchedReasons: string[] = [];
  if (categoryTier === 'exact') {
    matchedReasons.push(item.category);
  } else if (categoryTier === 'related') {
    matchedReasons.push(`Related: ${item.category}`);
  }
  if (colorRes.matchedColor) {
    matchedReasons.push(colorRes.matchedColor);
  }
  if (query.subCategory && matchesProductSubCategory(item, query.subCategory)) {
    matchedReasons.push(query.subCategory);
  }

  return {
    matched,
    similarityPct,
    rankScore:
      tierPriorityBonus +
      subCatBonus +
      similarityPct * 20 +
      Math.round(imagePixelSim * 220) +
      Math.round(colorRes.score * 120),
    categoryTier,
    matchedReasons,
  };
}
