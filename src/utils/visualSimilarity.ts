import { matchesProductSubCategory } from './calculations';
import { scoreProductSearchMatch } from './smartDiscovery';

export interface VisualComparableProduct {
  id: string;
  catalogProductId?: string;
  productNumber?: string;
  name: string;
  category: string;
  subCategory?: string;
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
  colors: string[];
  keywords: string[];
  pattern?: string;
  style?: string;
  brightness?: string;
  isGold: boolean;
  signature?: VisualSignature | null;
}

export const VISUAL_SIMILARITY_PRIMARY_THRESHOLD = 52;
export const VISUAL_SIMILARITY_FALLBACK_THRESHOLD = 45;

const COLOR_ALIAS_GROUPS: Record<string, string[]> = {
  pink: ['pink', 'rose', 'magenta', 'fuchsia', 'blush', 'peach', 'coral', 'rani'],
  red: ['red', 'crimson', 'scarlet', 'vermilion', 'maroon', 'wine', 'burgundy', 'ruby'],
  maroon: ['maroon', 'wine', 'burgundy', 'oxblood', 'red', 'crimson'],
  orange: ['orange', 'coral', 'tangerine', 'peach', 'rust', 'terracotta'],
  brown: ['brown', 'tan', 'camel', 'khaki', 'bronze', 'copper', 'coffee', 'chocolate', 'beige'],
  gold: ['gold', 'golden', 'champagne', 'amber', 'mustard', 'yellow', 'bronze', 'zari'],
  yellow: ['yellow', 'lemon', 'mustard', 'haldi', 'gold', 'amber', 'cream'],
  green: ['green', 'emerald', 'mint', 'olive', 'mehendi', 'sage', 'pista', 'bottle', 'teal'],
  navy: ['navy', 'indigo', 'midnight', 'blue', 'royal'],
  blue: ['blue', 'sky', 'cyan', 'turquoise', 'teal', 'navy', 'cobalt', 'denim'],
  purple: ['purple', 'violet', 'lavender', 'lilac', 'plum', 'mauve', 'wine'],
  white: ['white', 'ivory', 'cream', 'off-white', 'pearl', 'silver', 'beige'],
  black: ['black', 'charcoal', 'jet', 'ebony', 'grey', 'gray'],
  grey: ['grey', 'gray', 'silver', 'ash', 'charcoal', 'slate'],
};

const RELATED_CATEGORY_AFFINITY: Array<[string, string, number]> = [
  ['Saree', 'Bridal & Ethnic Wear', 0.65],
  ['Saree', "Women's Clothing", 0.56],
  ['Kurti', "Women's Clothing", 0.68],
  ['Kurti', 'Top', 0.58],
  ['Kurti', 'Bridal & Ethnic Wear', 0.54],
  ["Women's Clothing", 'Top', 0.62],
  ["Women's Clothing", 'Bottom Wear', 0.56],
  ["Women's Clothing", 'Bridal & Ethnic Wear', 0.62],
  ["Women's Clothing", 'Nightwear & Loungewear', 0.55],
  ["Women's Clothing", 'Winter Collection', 0.52],
  ['Cosmetics', 'Cosmetics & Beauty Products', 0.92],
  ['Cosmetics', 'Skincare', 0.6],
  ['Cosmetics & Beauty Products', 'Skincare', 0.6],
  ['Cosmetics & Beauty Products', 'Hair Care & Styling', 0.52],
  ['Cosmetics & Beauty Products', 'Perfumes & Fragrances', 0.48],
  ["Women's Jewellery", 'Bridal & Ethnic Wear', 0.6],
  ["Women's Jewellery", 'Fashion Accessories', 0.58],
  ['Bags & Wallets', 'Fashion Accessories', 0.62],
  ["Women's Innerwear", 'Nightwear & Loungewear', 0.58],
];

const RELATED_CATEGORY_MAP = new Map<string, number>();
for (const [a, b, score] of RELATED_CATEGORY_AFFINITY) {
  RELATED_CATEGORY_MAP.set(`${a}::${b}`, score);
  RELATED_CATEGORY_MAP.set(`${b}::${a}`, score);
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

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumSum = 0;
    let lumSqSum = 0;
    let count = 0;

    // Border pixels often are white/light studio backgrounds; weight center pixels 2x
    const lumGrid = new Float32Array(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const a = imgData[i + 3];
        if (a < 128) continue;
        const r = imgData[i];
        const g = imgData[i + 1];
        const b = imgData[i + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        lumGrid[y * width + x] = lum;

        const inCenter =
          x >= width * 0.15 &&
          x <= width * 0.85 &&
          y >= height * 0.12 &&
          y <= width * 0.88;
        const isLikelyStudioBg = !inCenter && lum > 0.92;
        if (isLikelyStudioBg) continue;

        const weight = inCenter ? 2 : 1;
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

    // Edge/pattern complexity inside central product region
    let edgeSum = 0;
    let edgeSamples = 0;
    const xStart = Math.max(1, Math.floor(width * 0.18));
    const xEnd = Math.min(width - 1, Math.ceil(width * 0.82));
    const yStart = Math.max(1, Math.floor(height * 0.15));
    const yEnd = Math.min(height - 1, Math.ceil(height * 0.85));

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
  rawUrl: string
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

    const timeout = window.setTimeout(() => finish(null), 4500);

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
  signal?: { cancelled: boolean }
): Promise<Map<string, VisualSignature>> {
  const result = new Map<string, VisualSignature>();
  const targets = items.filter((it) => Boolean(it.imageDataUrl || it.imageDataUrls?.[0]));
  const concurrency = 6;
  let cursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, targets.length) }, async () => {
    while (!signal?.cancelled) {
      const idx = cursor;
      cursor += 1;
      if (idx >= targets.length) break;
      const item = targets[idx];
      const primaryUrl = item.imageDataUrl || item.imageDataUrls?.[0] || '';
      if (!primaryUrl) continue;
      const sig = await extractImageVisualSignatureFromUrl(primaryUrl);
      if (sig) {
        result.set(item.id, sig);
      }
    }
  });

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

  const colorPaletteSim = 0.65 * histSim + 0.35 * rgbSim;
  const structureToneSim = 0.42 * lumSim + 0.36 * edgeSim + 0.22 * aspectSim;
  return Math.max(0, Math.min(1, 0.66 * colorPaletteSim + 0.34 * structureToneSim));
}

function computeSemanticColorSimilarity(
  queryColors: string[],
  item: VisualComparableProduct,
  productSig?: VisualSignature | null
): number {
  const haystack = `${item.color || ''} ${item.name || ''} ${item.description || ''}`.toLowerCase();
  const sigColors = (productSig?.dominantColors || []).map((c) => c.toLowerCase());
  const normalizedQuery = Array.from(
    new Set(queryColors.map((c) => c.trim().toLowerCase()).filter(Boolean))
  );
  if (normalizedQuery.length === 0) return 0;

  let best = 0;
  let total = 0;
  for (const qc of normalizedQuery) {
    let score = 0;
    if (haystack.includes(qc) || sigColors.includes(qc)) {
      score = 1;
    } else {
      const aliases = COLOR_ALIAS_GROUPS[qc] || [];
      if (aliases.some((alias) => haystack.includes(alias) || sigColors.includes(alias))) {
        score = 0.72;
      }
    }
    best = Math.max(best, score);
    total += score;
  }
  const avg = total / normalizedQuery.length;
  return Math.max(0, Math.min(1, 0.7 * best + 0.3 * avg));
}

function computeCategorySimilarity(
  queryCat: string,
  querySub: string,
  item: VisualComparableProduct
): number {
  const cleanCat = queryCat.trim();
  const itemCat = String(item.category || '').trim();
  if (!cleanCat || !itemCat) return 0;
  if (itemCat === cleanCat) {
    if (querySub && matchesProductSubCategory(item, querySub)) {
      return 1;
    }
    return 0.88;
  }
  const affinity = RELATED_CATEGORY_MAP.get(`${cleanCat}::${itemCat}`);
  return affinity || 0;
}

function computeKeywordStyleSimilarity(
  query: VisualQueryProfile,
  item: VisualComparableProduct
): number {
  const extraTokens = [query.pattern, query.style, query.brightness]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter((v) => v.length >= 3);
  const terms = Array.from(
    new Set(
      [...query.keywords, ...extraTokens]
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
  const coverage = Math.min(1, hits / Math.min(4, terms.length));
  const avgStrength = weightedSum / hits;
  return Math.max(0, Math.min(1, 0.65 * coverage + 0.35 * avgStrength));
}

export interface VisualMatchResult {
  matched: boolean;
  similarityPct: number; // 0..100
  rankScore: number;
}

export function computeVisualSimilarityMatch(
  query: VisualQueryProfile,
  item: VisualComparableProduct,
  productSig?: VisualSignature | null
): VisualMatchResult {
  const categorySim = computeCategorySimilarity(query.category, query.subCategory, item);
  const colorSemanticSim = computeSemanticColorSimilarity(query.colors, item, productSig);
  const styleKeywordSim = computeKeywordStyleSimilarity(query, item);

  const hasPixelComparison = Boolean(query.signature && productSig);
  const imagePixelSim =
    query.signature && productSig
      ? computeImageSignatureSimilarity(query.signature, productSig)
      : 0;

  let baseScore01 = 0;
  if (hasPixelComparison) {
    const hasCategory = Boolean(query.category);
    baseScore01 = hasCategory
      ? 0.42 * imagePixelSim +
        0.26 * categorySim +
        0.16 * colorSemanticSim +
        0.16 * styleKeywordSim
      : 0.62 * imagePixelSim + 0.22 * colorSemanticSim + 0.16 * styleKeywordSim;
  } else {
    const hasCategory = Boolean(query.category);
    baseScore01 = hasCategory
      ? 0.44 * categorySim + 0.3 * colorSemanticSim + 0.26 * styleKeywordSim
      : 0.56 * colorSemanticSim + 0.44 * styleKeywordSim;
  }

  let similarityPct = Math.round(baseScore01 * 100);
  if (query.isGold && item.isGold) {
    similarityPct += 8;
  }
  if (query.subCategory && matchesProductSubCategory(item, query.subCategory)) {
    similarityPct += 8;
  }
  similarityPct = Math.max(0, Math.min(100, similarityPct));

  return {
    matched: similarityPct >= VISUAL_SIMILARITY_PRIMARY_THRESHOLD,
    similarityPct,
    rankScore: similarityPct * 12 + Math.round(imagePixelSim * 150),
  };
}
