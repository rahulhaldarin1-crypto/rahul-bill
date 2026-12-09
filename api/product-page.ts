import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const FIREBASE_PROJECT_ID =
  (
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    'rahul-bill'
  ).trim() || 'rahul-bill';
const DEFAULT_SITE_URL = 'https://glamourgalleria.top';
const DEFAULT_TITLE = 'Glamour Galleria - Online Shopping';
const DEFAULT_DESCRIPTION =
  "Shop Women's sarees, kurtis, jewellery, Men's apparel & Unisex perfumes at Glamour Galleria. Great prices, quality styles & fast delivery.";
const DEFAULT_IMAGE_PATH = '/pwa-512x512.png';
const GG_MESSAGE_TITLE = 'GG MESSAGE - Glamour Galleria';
const GG_MESSAGE_DESCRIPTION =
  'Chat with verified Glamour Galleria shoppers, share photos & videos, and place voice or video calls in GG MESSAGE.';
const GG_MESSAGE_OG_IMAGE_PATH = '/gg-message-og.png';
const VIDEO_URL_REGEX = /\.(mp4|webm|mov|m4v|ogg|ogv|avi|mkv)(\?.*)?$/i;

const KNOWN_PRODUCT_CATEGORIES = [
  "Women's Clothing",
  'Saree',
  'Cosmetics',
  'Top',
  'Kurti',
  'Winter Collection',
  "Women's Jewellery",
  'Cosmetics & Beauty Products',
  'Perfumes & Fragrances',
  "Women's Innerwear",
  'Fashion Accessories',
  'Bottom Wear',
  'Nightwear & Loungewear',
  'Activewear & Sportswear',
  'Maternity & Nursing',
  'Bridal & Ethnic Wear',
  'Skincare',
  'Hair Care & Styling',
  'Personal Care & Hygiene',
  'Bags & Wallets',
  'Jacket',
  'Sweater',
  'Trouser',
  'Half Pant',
  'Full Pant',
  'Shirts',
  'T-Shirts',
  'Jeans',
  "Men's Ethnic / Kurta",
  'Watches & Accessories',
  "Men's Perfumes & Grooming",
  'Footwear',
  'Sunglasses & Eyewear',
  'Bags & Backpacks',
  'Caps & Hats',
] as const;

const WOMEN_CATEGORY_SET = new Set([
  "Women's Clothing",
  'Saree',
  'Cosmetics',
  'Top',
  'Kurti',
  'Winter Collection',
  "Women's Jewellery",
  'Cosmetics & Beauty Products',
  'Perfumes & Fragrances',
  "Women's Innerwear",
  'Fashion Accessories',
  'Bottom Wear',
  'Nightwear & Loungewear',
  'Activewear & Sportswear',
  'Maternity & Nursing',
  'Bridal & Ethnic Wear',
  'Skincare',
  'Hair Care & Styling',
  'Personal Care & Hygiene',
  'Bags & Wallets',
]);

const MEN_CATEGORY_SET = new Set([
  'Winter Collection',
  'Jacket',
  'Sweater',
  'Trouser',
  'Half Pant',
  'Full Pant',
  'Shirts',
  'T-Shirts',
  'Jeans',
  "Men's Ethnic / Kurta",
  'Watches & Accessories',
  "Men's Perfumes & Grooming",
  'Footwear',
]);

const UNISEX_CATEGORY_SET = new Set([
  'Perfumes & Fragrances',
  'Sunglasses & Eyewear',
  'Bags & Backpacks',
  'Caps & Hats',
  'Watches & Accessories',
  'Footwear',
  'Winter Collection',
  'Activewear & Sportswear',
  'Skincare',
]);

let cachedHtmlTemplate: { html: string; origin: string; fetchedAt: number } | null =
  null;

interface ResolvedProductImage {
  url: string;
  type?: string;
  width?: number;
  height?: number;
}

interface ResolvedProductMeta {
  id: string;
  name: string;
  category: string;
  audience: string;
  stockQty?: number;
  description: string;
  price?: number;
  imageUrl: string;
  imageType?: string;
  imageWidth?: number;
  imageHeight?: number;
  images: ResolvedProductImage[];
}

interface BrowseSeoContext {
  gender: 'ALL' | 'women' | 'men' | 'unisex';
  category: string;
  subCategory: string;
}

function escapeHtmlAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function slugifySeoSegment(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' ')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractProductKeyParts(rawSegment: string): {
  rawKey: string;
  extractedId: string;
  extractedSlug: string;
} {
  const rawKey = String(rawSegment || '').trim();
  if (!rawKey) {
    return { rawKey: '', extractedId: '', extractedSlug: '' };
  }
  const sepIdx = rawKey.indexOf('--');
  if (sepIdx !== -1) {
    const slugPart = rawKey.slice(0, sepIdx).trim();
    const idPart = rawKey.slice(sepIdx + 2).trim();
    if (idPart) {
      return {
        rawKey,
        extractedId: idPart,
        extractedSlug: slugifySeoSegment(slugPart),
      };
    }
  }
  return {
    rawKey,
    extractedId: '',
    extractedSlug: slugifySeoSegment(rawKey),
  };
}

function resolveGenderSlug(audience?: string, category?: string): 'women' | 'men' | 'unisex' {
  const clean = String(audience || '').trim().toLowerCase();
  if (clean === 'men') return 'men';
  if (clean === 'both / unisex' || clean === 'unisex') return 'unisex';
  if (clean === 'women') return 'women';
  const cat = String(category || '').trim();
  if (WOMEN_CATEGORY_SET.has(cat)) return 'women';
  if (MEN_CATEGORY_SET.has(cat)) return 'men';
  if (UNISEX_CATEGORY_SET.has(cat)) return 'unisex';
  return 'women';
}

function formatCategoryDisplayContext(category?: string, gender?: string): string {
  const cleanCategory = String(category || '').trim();
  const g = String(gender || '').trim().toLowerCase();
  if (!cleanCategory) {
    if (g === 'women') return "Women's Fashion";
    if (g === 'men') return "Men's Fashion";
    if (g === 'unisex' || g === 'both / unisex') return 'Unisex Lifestyle & Gifts';
    return 'Fashion & Lifestyle';
  }
  const catLower = cleanCategory.toLowerCase();
  if (g === 'women') {
    return catLower.includes('women') || catLower.includes('bridal') || catLower.includes('maternity')
      ? cleanCategory
      : `Women's ${cleanCategory}`;
  }
  if (g === 'men') {
    return catLower.includes('men') ? cleanCategory : `Men's ${cleanCategory}`;
  }
  if (g === 'unisex' || g === 'both / unisex') {
    return catLower.includes('unisex') ? cleanCategory : `Unisex ${cleanCategory}`;
  }
  return cleanCategory;
}

function clampSeoDescription(text: string, maxLen = 160): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 3).trim();
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > maxLen * 0.65 ? sliced.slice(0, lastSpace) : sliced;
  return `${cutoff.replace(/[,.;:\-–—]+$/, '').trim()}...`;
}

function matchCategoryName(rawSlugOrName: string): string {
  const clean = String(rawSlugOrName || '').trim();
  if (!clean || clean.toUpperCase() === 'ALL') return 'ALL';
  const targetSlug = slugifySeoSegment(clean);
  for (const cat of KNOWN_PRODUCT_CATEGORIES) {
    if (
      cat.toLowerCase() === clean.toLowerCase() ||
      slugifySeoSegment(cat) === targetSlug
    ) {
      return cat;
    }
  }
  const pretty = clean
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return pretty || 'ALL';
}

function buildCleanProductCanonical(
  meta: ResolvedProductMeta,
  origin: string
): string {
  const genderSlug = resolveGenderSlug(meta.audience, meta.category);
  const catSlug = slugifySeoSegment(meta.category) || 'collection';
  const prodSlug = slugifySeoSegment(meta.name) || 'product';
  const rawId = String(meta.id || '').trim();
  const seg = rawId ? `${prodSlug}--${rawId}` : prodSlug;
  return `${origin}/product/${encodeURIComponent(genderSlug)}/${encodeURIComponent(catSlug)}/${encodeURIComponent(seg)}`;
}

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue || '');
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return String(v.timestampValue || '');
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] } | undefined)?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const fields =
      (v.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields ||
      {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDocument(
  docJson: unknown
): Record<string, unknown> | null {
  if (!docJson || typeof docJson !== 'object') return null;
  const obj = docJson as { fields?: Record<string, unknown>; name?: string };
  if (!obj.fields || typeof obj.fields !== 'object') return null;
  const parsed: Record<string, unknown> = {};
  for (const [k, fv] of Object.entries(obj.fields)) {
    parsed[k] = decodeFirestoreValue(fv);
  }
  if (typeof obj.name === 'string') {
    const seg = obj.name.split('/').pop();
    if (seg) {
      parsed._docId = seg;
      if (!parsed.id) parsed.id = seg;
    }
  }
  return parsed;
}

function isVideoMediaUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.startsWith('data:video/') ||
    lower.includes('/video/upload/') ||
    VIDEO_URL_REGEX.test(lower)
  );
}

function ensureHttpsOrigin(origin: string): string {
  const trimmed = String(origin || '').trim();
  if (!trimmed) return DEFAULT_SITE_URL;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) {
    return trimmed;
  }
  return trimmed.replace(/^http:\/\//i, 'https://');
}

function extractRawUrlFromCandidate(candidate: unknown): string {
  if (typeof candidate === 'string') return candidate.trim();
  if (candidate && typeof candidate === 'object') {
    const obj = candidate as Record<string, unknown>;
    const rType = String(obj.resourceType || obj.type || '').toLowerCase();
    if (rType === 'video') return '';
    for (const key of ['secureUrl', 'secure_url', 'url', 'src', 'imageUrl', 'image']) {
      if (typeof obj[key] === 'string' && String(obj[key]).trim()) {
        return String(obj[key]).trim();
      }
    }
  }
  return '';
}

function formatSocialOgImageUrl(url: string): string {
  const marker = '/image/upload/';
  if (!url.includes('res.cloudinary.com/') || !url.includes(marker)) {
    return url;
  }
  const idx = url.indexOf(marker);
  if (idx === -1) return url;

  const prefix = url.slice(0, idx + marker.length);
  let rest = url.slice(idx + marker.length);
  if (/^s--[A-Za-z0-9_-]+--\//.test(rest)) {
    return url;
  }
  const socialTransform = 'f_jpg,q_auto:good,w_1200,h_1200,c_pad,b_white';

  while (true) {
    const firstSlash = rest.indexOf('/');
    if (firstSlash === -1) {
      return `${prefix}${socialTransform}/${rest}`;
    }
    const firstSeg = rest.slice(0, firstSlash);
    if (
      !/^v\d+$/.test(firstSeg) &&
      /(^|,)(?:f_|q_|w_|h_|c_|b_|dpr_|ar_)[a-z0-9_.:-]+/i.test(firstSeg)
    ) {
      rest = rest.slice(firstSlash + 1);
      continue;
    }
    break;
  }

  return `${prefix}${socialTransform}/${rest}`;
}

function normalizeImageCandidateUrl(
  rawUrl: unknown,
  fallbackOrigin: string
): string {
  let trimmed = extractRawUrlFromCandidate(rawUrl);
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return '';
  }
  if (isVideoMediaUrl(trimmed)) return '';

  const httpsOrigin = ensureHttpsOrigin(fallbackOrigin);
  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  } else if (trimmed.startsWith('/')) {
    trimmed = `${httpsOrigin}${trimmed}`;
  } else if (
    !/^https?:\/\//i.test(trimmed) &&
    /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/|$)/.test(trimmed)
  ) {
    trimmed = `https://${trimmed}`;
  }

  if (!/^https?:\/\//i.test(trimmed)) return '';
  if (trimmed.toLowerCase().startsWith('http://')) {
    trimmed = `https://${trimmed.slice('http://'.length)}`;
  }

  return formatSocialOgImageUrl(trimmed);
}

function detectImageMimeType(url: string): string | undefined {
  const lower = url.toLowerCase();
  if (lower.includes('/f_jpg') || lower.includes(',f_jpg')) {
    return 'image/jpeg';
  }
  const cleanPath = lower.split('?')[0];
  if (cleanPath.endsWith('.jpg') || cleanPath.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (cleanPath.endsWith('.png')) return 'image/png';
  if (cleanPath.endsWith('.gif')) return 'image/gif';
  if (cleanPath.endsWith('.webp')) return 'image/webp';
  return undefined;
}

function detectImageDimensions(url: string): { width?: number; height?: number } {
  const lower = url.toLowerCase();
  if (
    lower.includes('res.cloudinary.com/') &&
    lower.includes('w_1200,h_1200,c_pad')
  ) {
    return { width: 1200, height: 1200 };
  }
  if (
    lower.includes('res.cloudinary.com/') &&
    lower.includes('w_800,h_800,c_pad')
  ) {
    return { width: 800, height: 800 };
  }
  if (lower.endsWith('/pwa-512x512.png')) {
    return { width: 512, height: 512 };
  }
  return {};
}

function collectProductImageCandidates(record: Record<string, unknown>): unknown[] {
  const rawCandidates: unknown[] = [];
  for (const arrayKey of ['imageDataUrls', 'images', 'photos', 'mediaRecords']) {
    const arr = record[arrayKey];
    if (Array.isArray(arr)) {
      rawCandidates.push(...arr);
    }
  }
  for (const singleKey of [
    'imageDataUrl',
    'imageUrl',
    'image',
    'thumbnail',
    'coverImage',
    'photo',
  ]) {
    if (record[singleKey] !== undefined && record[singleKey] !== null) {
      rawCandidates.push(record[singleKey]);
    }
  }
  return rawCandidates;
}

function pickAllProductImages(
  record: Record<string, unknown>,
  fallbackOrigin: string,
  fallbackStoreImage: string,
  resolvedId?: string
): ResolvedProductImage[] {
  const rawCandidates = collectProductImageCandidates(record);
  const dedupedRaw: string[] = [];
  const seenRaw = new Set<string>();

  for (const candidate of rawCandidates) {
    const raw = extractRawUrlFromCandidate(candidate);
    if (!raw || seenRaw.has(raw)) continue;
    if (isVideoMediaUrl(raw) || raw.startsWith('blob:')) continue;
    const isHttpLike =
      raw.startsWith('//') ||
      raw.startsWith('/') ||
      /^https?:\/\//i.test(raw) ||
      /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/|$)/.test(raw);
    const isBase64Img =
      /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,[A-Za-z0-9+/=]+$/i.test(raw);
    if (!isHttpLike && !isBase64Img) continue;
    seenRaw.add(raw);
    dedupedRaw.push(raw);
  }

  const productId = String(resolvedId || record.id || '').trim();
  const httpsOrigin = ensureHttpsOrigin(fallbackOrigin);
  const resolvedImages: ResolvedProductImage[] = [];
  const seenResolved = new Set<string>();

  for (let idx = 0; idx < dedupedRaw.length && resolvedImages.length < 8; idx += 1) {
    const raw = dedupedRaw[idx];
    const normalized = normalizeImageCandidateUrl(raw, fallbackOrigin);
    if (normalized) {
      if (!seenResolved.has(normalized)) {
        seenResolved.add(normalized);
        const dims = detectImageDimensions(normalized);
        resolvedImages.push({
          url: normalized,
          type: detectImageMimeType(normalized),
          width: dims.width,
          height: dims.height,
        });
      }
      continue;
    }

    if (productId) {
      const dataMatch = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,[A-Za-z0-9+/=]+$/i.exec(
        raw
      );
      if (dataMatch) {
        const mime =
          dataMatch[1].toLowerCase() === 'image/jpg'
            ? 'image/jpeg'
            : dataMatch[1].toLowerCase();
        const proxyUrl = `${httpsOrigin}/api/product-image?id=${encodeURIComponent(productId)}${
          idx > 0 ? `&idx=${idx}` : ''
        }`;
        if (!seenResolved.has(proxyUrl)) {
          seenResolved.add(proxyUrl);
          resolvedImages.push({
            url: proxyUrl,
            type: mime,
          });
        }
      }
    }
  }

  if (resolvedImages.length > 0) {
    return resolvedImages;
  }

  const fallbackDims = detectImageDimensions(fallbackStoreImage);
  return [
    {
      url: fallbackStoreImage,
      type: detectImageMimeType(fallbackStoreImage),
      width: fallbackDims.width,
      height: fallbackDims.height,
    },
  ];
}

function buildProductDescription(
  name: string,
  category: string,
  audience: string,
  rawDesc: unknown,
  priceValue: unknown,
  stockQty?: number
): string {
  const cleanedDesc = String(rawDesc || '')
    .replace(/\s+/g, ' ')
    .trim();
  const numericPrice = Number(priceValue);
  const hasValidPrice = Number.isFinite(numericPrice) && numericPrice > 0;
  const formattedPrice = hasValidPrice
    ? `₹${new Intl.NumberFormat('en-IN', {
        maximumFractionDigits: numericPrice % 1 === 0 ? 0 : 2,
      }).format(numericPrice)}`
    : '';
  const genderSlug = resolveGenderSlug(audience, category);
  const categoryContext = formatCategoryDisplayContext(category, genderSlug);
  const inStock = stockQty === undefined || Number(stockQty) > 0;
  const stockPhrase = inStock ? 'In stock' : 'Currently out of stock';

  const raw = cleanedDesc
    ? `${name} (${categoryContext}${formattedPrice ? `, ${formattedPrice}` : ''}) at Glamour Galleria. ${stockPhrase}. ${cleanedDesc}`
    : `Buy ${name} in ${categoryContext}${formattedPrice ? ` for ${formattedPrice}` : ''} at Glamour Galleria. ${stockPhrase} with pan-India delivery & easy ordering.`;
  return clampSeoDescription(raw, 160);
}

function toResolvedProductMeta(
  record: Record<string, unknown>,
  fallbackOrigin: string,
  fallbackStoreImage: string,
  overrideId?: string,
  isCatalogRecord = true
): ResolvedProductMeta | null {
  const name = String(record.name || '').trim();
  if (!name) return null;

  const sellerId = String(record.sellerId || '').trim();
  const sellerStatus = String(record.sellerApprovalStatus || '')
    .trim()
    .toLowerCase();
  if (
    sellerId &&
    sellerId.toLowerCase() !== 'admin' &&
    sellerStatus &&
    sellerStatus !== 'approved'
  ) {
    return null;
  }

  const priceRaw = record.sellingPrice ?? record.price;
  const priceNum = Number(priceRaw);
  const rawRecordId = String(record.id || record._docId || '').trim();
  const baseId = overrideId || rawRecordId;
  const resolvedId =
    isCatalogRecord && baseId && !/^cat-/i.test(baseId)
      ? `cat-${baseId}`
      : baseId;
  const category = String(record.category || '').trim() || "Women's Clothing";
  const audience = String(record.audience || '').trim();
  const stockRaw = record.stockQty;
  const stockQty =
    stockRaw !== undefined && stockRaw !== null && stockRaw !== '' && Number.isFinite(Number(stockRaw))
      ? Number(stockRaw)
      : undefined;

  const images = pickAllProductImages(
    record,
    fallbackOrigin,
    fallbackStoreImage,
    resolvedId
  );
  const primary = images[0];

  return {
    id: resolvedId,
    name,
    category,
    audience,
    stockQty,
    description: buildProductDescription(
      name,
      category,
      audience,
      record.description,
      priceNum,
      stockQty
    ),
    price: Number.isFinite(priceNum) && priceNum > 0 ? priceNum : undefined,
    imageUrl: primary.url,
    imageType: primary.type,
    imageWidth: primary.width,
    imageHeight: primary.height,
    images,
  };
}

async function fetchFirestoreJson(urlPath: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${urlPath}`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function resolveStoreLogoFallback(
  fallbackOrigin: string,
  preFetchedSettingsJson?: unknown
): Promise<string> {
  const defaultLogo = `${fallbackOrigin}${DEFAULT_IMAGE_PATH}`;
  const settingsJson =
    preFetchedSettingsJson !== undefined
      ? preFetchedSettingsJson
      : await fetchFirestoreJson('settings/business');
  const decoded = decodeFirestoreDocument(settingsJson);
  if (!decoded) return defaultLogo;
  const normalizedLogo = normalizeImageCandidateUrl(
    decoded.logoDataUrl,
    fallbackOrigin
  );
  return normalizedLogo || defaultLogo;
}

async function resolveProductByKey(
  rawSegment: string,
  fallbackOrigin: string
): Promise<{ product: ResolvedProductMeta | null; fallbackLogoUrl: string }> {
  const defaultLogo = `${fallbackOrigin}${DEFAULT_IMAGE_PATH}`;
  try {
    const parts = extractProductKeyParts(rawSegment);
    const cleanKey = (parts.extractedId || parts.rawKey).trim();
    if (!cleanKey) {
      return { product: null, fallbackLogoUrl: defaultLogo };
    }

    const strippedCatId = /^cat-/i.test(cleanKey)
      ? cleanKey.slice(4).trim()
      : cleanKey;

    const directLookupPromise = /^[a-zA-Z0-9_-]{1,128}$/.test(strippedCatId)
      ? fetchFirestoreJson(`products/${encodeURIComponent(strippedCatId)}`)
      : Promise.resolve(null);
    const rawDirectLookupPromise =
      strippedCatId !== cleanKey && /^[a-zA-Z0-9_-]{1,128}$/.test(cleanKey)
        ? fetchFirestoreJson(`products/${encodeURIComponent(cleanKey)}`)
        : Promise.resolve(null);
    const settingsPromise = fetchFirestoreJson('settings/business');

    const [directDocJson, rawDirectDocJson, settingsJson] = await Promise.all([
      directLookupPromise,
      rawDirectLookupPromise,
      settingsPromise,
    ]);
    const fallbackLogoUrl = await resolveStoreLogoFallback(
      fallbackOrigin,
      settingsJson
    );

    const decodedDirect =
      decodeFirestoreDocument(directDocJson) ||
      decodeFirestoreDocument(rawDirectDocJson);
    if (decodedDirect) {
      const meta = toResolvedProductMeta(
        decodedDirect,
        fallbackOrigin,
        fallbackLogoUrl,
        cleanKey,
        true
      );
      if (meta) return { product: meta, fallbackLogoUrl };
    }

    const normalizedTarget = cleanKey.toLowerCase();
    const normalizedStripped = strippedCatId.toLowerCase();
    const normalizedSlug = parts.extractedSlug || slugifySeoSegment(cleanKey);

    const settingsDecoded = decodeFirestoreDocument(settingsJson);
    if (
      settingsDecoded &&
      typeof settingsDecoded.viewPanel === 'object' &&
      settingsDecoded.viewPanel
    ) {
      const viewPanel = settingsDecoded.viewPanel as Record<string, unknown>;
      const shopping = viewPanel.shopping as Record<string, unknown> | undefined;
      const customItems = Array.isArray(shopping?.items) ? shopping.items : [];
      for (const rawItem of customItems) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const item = rawItem as Record<string, unknown>;
        const itemId = String(item.id || '').trim();
        const itemName = String(item.name || '').trim();
        const matchesId =
          itemId.toLowerCase() === normalizedTarget ||
          itemId.toLowerCase() === normalizedStripped;
        const matchesSlug =
          Boolean(normalizedSlug) && slugifySeoSegment(itemName) === normalizedSlug;
        if (matchesId || matchesSlug) {
          const meta = toResolvedProductMeta(
            item,
            fallbackOrigin,
            fallbackLogoUrl,
            itemId || cleanKey,
            false
          );
          if (meta) return { product: meta, fallbackLogoUrl };
        }
      }
    }

    let pageToken = '';
    for (let page = 0; page < 5; page += 1) {
      const queryPath = pageToken
        ? `products?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
        : 'products?pageSize=300';
      const productsJson = await fetchFirestoreJson(queryPath);
      if (!productsJson || typeof productsJson !== 'object') break;

      const typedResp = productsJson as {
        documents?: unknown[];
        nextPageToken?: string;
      };
      const docs = Array.isArray(typedResp.documents) ? typedResp.documents : [];
      for (const d of docs) {
        const decoded = decodeFirestoreDocument(d);
        if (!decoded) continue;
        const fieldId = String(decoded.id || '').trim();
        const firestoreDocId = String(decoded._docId || fieldId).trim();
        const docNumber = String(decoded.productNumber || '').trim();
        const docSlug = String(decoded.slug || '').trim();
        const docName = String(decoded.name || '').trim();
        const matchesId =
          fieldId.toLowerCase() === normalizedTarget ||
          `cat-${fieldId}`.toLowerCase() === normalizedTarget ||
          fieldId.toLowerCase() === normalizedStripped ||
          firestoreDocId.toLowerCase() === normalizedTarget ||
          `cat-${firestoreDocId}`.toLowerCase() === normalizedTarget ||
          firestoreDocId.toLowerCase() === normalizedStripped ||
          (Boolean(docNumber) &&
            (docNumber.toLowerCase() === normalizedTarget ||
              docNumber.toLowerCase() === normalizedStripped)) ||
          (Boolean(docSlug) &&
            (docSlug.toLowerCase() === normalizedTarget ||
              docSlug.toLowerCase() === normalizedStripped));
        const matchesSlug =
          Boolean(normalizedSlug) && slugifySeoSegment(docName) === normalizedSlug;
        if (matchesId || matchesSlug) {
          const meta = toResolvedProductMeta(
            decoded,
            fallbackOrigin,
            fallbackLogoUrl,
            fieldId || firestoreDocId || cleanKey,
            true
          );
          if (meta) return { product: meta, fallbackLogoUrl };
        }
      }

      if (!typedResp.nextPageToken) break;
      pageToken = typedResp.nextPageToken;
    }

    return { product: null, fallbackLogoUrl };
  } catch (err) {
    console.error('[api/product-page] resolveProductByKey fallback:', err);
    return { product: null, fallbackLogoUrl: defaultLogo };
  }
}

function getMinimalFallbackHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${DEFAULT_TITLE}</title>
    <meta name="description" content="${DEFAULT_DESCRIPTION}" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;
}

function getModuleDirectory(): string {
  try {
    if (typeof import.meta?.url === 'string' && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // ignore in non-file environments
  }
  return '';
}

async function getHtmlTemplate(origin: string): Promise<string> {
  const moduleDir = getModuleDirectory();
  const candidates = [
    path.join(process.cwd(), 'dist', 'index.html'),
    ...(moduleDir ? [path.resolve(moduleDir, '..', 'dist', 'index.html')] : []),
    path.join(process.cwd(), '.vercel', 'output', 'static', 'index.html'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath, 'utf8');
      }
    } catch {
      // continue to next candidate
    }
  }

  if (
    cachedHtmlTemplate &&
    cachedHtmlTemplate.origin === origin &&
    Date.now() - cachedHtmlTemplate.fetchedAt < 5 * 60 * 1000
  ) {
    return cachedHtmlTemplate.html;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const resp = await fetch(`${origin}/index.html`, {
        headers: { Accept: 'text/html' },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (resp.ok) {
        const html = await resp.text();
        if (html.includes('<head') && html.includes('</head>')) {
          cachedHtmlTemplate = { html, origin, fetchedAt: Date.now() };
          return html;
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // fallback below
  }

  return getMinimalFallbackHtml();
}

function stripExistingSeoMetaTags(
  html: string,
  includeAppShellIcons = false
): string {
  let out = html
    .replace(/<title[^>]*>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta[^>]+name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']robots["'][^>]*>\s*/gi, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+property=["']product:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(
      /<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi,
      ''
    );

  if (includeAppShellIcons) {
    out = out
      .replace(/<link[^>]+rel=["']manifest["'][^>]*>\s*/gi, '')
      .replace(/<link[^>]+rel=["']apple-touch-icon["'][^>]*>\s*/gi, '')
      .replace(/<link[^>]+rel=["']icon["'][^>]*>\s*/gi, '')
      .replace(/<meta[^>]+name=["']theme-color["'][^>]*>\s*/gi, '')
      .replace(/<meta[^>]+name=["']apple-mobile-web-app-title["'][^>]*>\s*/gi, '');
  }

  return out;
}

function isStandaloneGgMessageOrigin(origin: string): boolean {
  try {
    const hostname = new URL(origin).hostname.trim().toLowerCase();
    return (
      hostname === 'message.glamourgalleria.top' ||
      hostname.startsWith('message.') ||
      hostname === 'ge.glamourgalleria.top' ||
      hostname.startsWith('ge.')
    );
  } catch {
    return false;
  }
}

function buildBrowseMetaFromContext(
  browse: BrowseSeoContext,
  origin: string
): {
  title: string;
  description: string;
  canonicalUrl: string;
  jsonLd: Record<string, unknown>;
} {
  let path = '/';
  if (browse.gender !== 'ALL' && browse.category !== 'ALL') {
    path = `/shop/${browse.gender}/${slugifySeoSegment(browse.category)}`;
  } else if (browse.gender !== 'ALL') {
    path = `/shop/${browse.gender}`;
  } else if (browse.category !== 'ALL') {
    path = `/shop/category/${slugifySeoSegment(browse.category)}`;
  }
  if (browse.category !== 'ALL' && browse.subCategory !== 'ALL' && path !== '/') {
    path = `${path}?sub=${encodeURIComponent(browse.subCategory)}`;
  }
  const canonicalUrl = `${origin}${path}`;

  let contextTitle = 'Shop Collection';
  let descTarget = 'trending fashion & lifestyle products';
  if (browse.category !== 'ALL') {
    const baseCategory =
      browse.gender !== 'ALL'
        ? formatCategoryDisplayContext(browse.category, browse.gender)
        : browse.category;
    contextTitle =
      browse.subCategory !== 'ALL'
        ? `${browse.subCategory} - ${baseCategory}`
        : baseCategory;
    descTarget =
      browse.subCategory !== 'ALL'
        ? `${browse.subCategory} in ${baseCategory}`
        : `${baseCategory} styles`;
  } else if (browse.gender === 'women') {
    contextTitle = "Women's Fashion, Ethnic Wear & Beauty";
    descTarget = "Women's sarees, kurtis, tops, jewellery & cosmetics";
  } else if (browse.gender === 'men') {
    contextTitle = "Men's Fashion, Shirts & Accessories";
    descTarget = "Men's shirts, t-shirts, trousers, jackets & watches";
  } else if (browse.gender === 'unisex') {
    contextTitle = 'Unisex Accessories, Perfumes & Gifts';
    descTarget = 'Unisex perfumes, sunglasses, bags & skincare';
  }

  const title = `${contextTitle} | Glamour Galleria`;
  const description = clampSeoDescription(
    `Explore ${descTarget} online at Glamour Galleria. Trendy quality fashion, affordable prices & fast doorstep delivery.`,
    160
  );

  return {
    title,
    description,
    canonicalUrl,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: title,
      description,
      url: canonicalUrl,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Glamour Galleria',
        url: `${origin}/`,
      },
    },
  };
}

function injectMetaTags(
  baseHtml: string,
  meta: ResolvedProductMeta | null,
  browse: BrowseSeoContext | null,
  origin: string,
  fallbackLogoUrl: string
): string {
  const isGgMessageHost = isStandaloneGgMessageOrigin(origin);
  const cleaned = stripExistingSeoMetaTags(baseHtml, isGgMessageHost);

  if (isGgMessageHost) {
    const canonicalUrl = `${origin}/`;
    const ogImgUrl = `${origin}${GG_MESSAGE_OG_IMAGE_PATH}`;
    const ggTags = [
      `    <title>${escapeHtmlAttr(GG_MESSAGE_TITLE)}</title>`,
      `    <meta name="theme-color" content="#0F4C5C" />`,
      `    <meta name="apple-mobile-web-app-title" content="GG MESSAGE" />`,
      `    <link rel="manifest" href="/manifest-message.json" />`,
      `    <link rel="apple-touch-icon" href="/gg-message-apple-touch-icon.png" />`,
      `    <link rel="icon" type="image/png" sizes="192x192" href="/gg-message-192x192.png" />`,
      `    <link rel="icon" type="image/png" sizes="512x512" href="/gg-message-512x512.png" />`,
      `    <meta name="robots" content="noindex, nofollow" />`,
      `    <meta name="description" content="${escapeHtmlAttr(GG_MESSAGE_DESCRIPTION)}" />`,
      `    <link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
      `    <meta property="og:locale" content="en_IN" />`,
      `    <meta property="og:site_name" content="GG MESSAGE" />`,
      `    <meta property="og:title" content="${escapeHtmlAttr(GG_MESSAGE_TITLE)}" />`,
      `    <meta property="og:description" content="${escapeHtmlAttr(GG_MESSAGE_DESCRIPTION)}" />`,
      `    <meta property="og:type" content="website" />`,
      `    <meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
      `    <meta property="og:image" content="${escapeHtmlAttr(ogImgUrl)}" />`,
      `    <meta property="og:image:secure_url" content="${escapeHtmlAttr(ogImgUrl)}" />`,
      `    <meta property="og:image:type" content="image/png" />`,
      `    <meta property="og:image:width" content="800" />`,
      `    <meta property="og:image:height" content="800" />`,
      `    <meta property="og:image:alt" content="${escapeHtmlAttr(GG_MESSAGE_TITLE)}" />`,
      `    <meta name="twitter:card" content="summary_large_image" />`,
      `    <meta name="twitter:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
      `    <meta name="twitter:title" content="${escapeHtmlAttr(GG_MESSAGE_TITLE)}" />`,
      `    <meta name="twitter:description" content="${escapeHtmlAttr(GG_MESSAGE_DESCRIPTION)}" />`,
      `    <meta name="twitter:image" content="${escapeHtmlAttr(ogImgUrl)}" />`,
      `    <meta name="twitter:image:alt" content="${escapeHtmlAttr(GG_MESSAGE_TITLE)}" />`,
    ];
    const ggBlock = ggTags.join('\n');
    if (/<meta[^>]+charset=[^>]*>/i.test(cleaned)) {
      return cleaned.replace(
        /<meta[^>]+charset=[^>]*>/i,
        (match) => `${match}\n${ggBlock}`
      );
    }
    if (/<head[^>]*>/i.test(cleaned)) {
      return cleaned.replace(/<head[^>]*>/i, (match) => `${match}\n${ggBlock}`);
    }
    return `${ggBlock}\n${cleaned}`;
  }

  const fallbackDims = detectImageDimensions(fallbackLogoUrl);
  const fallbackImgObj: ResolvedProductImage = {
    url: fallbackLogoUrl,
    type: detectImageMimeType(fallbackLogoUrl),
    width: fallbackDims.width,
    height: fallbackDims.height,
  };

  let pageTitle = DEFAULT_TITLE;
  let ogTitle = DEFAULT_TITLE;
  let description = DEFAULT_DESCRIPTION;
  let canonicalUrl = `${origin}/`;
  let ogType = 'website';
  let resolvedImageList = [fallbackImgObj];
  let jsonLdPayload: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: 'Glamour Galleria',
    url: canonicalUrl,
    description: DEFAULT_DESCRIPTION,
    priceRange: '₹₹',
  };

  let availabilityOg = 'in stock';

  if (meta) {
    canonicalUrl = buildCleanProductCanonical(meta, origin);
    const genderSlug = resolveGenderSlug(meta.audience, meta.category);
    const categoryContext = formatCategoryDisplayContext(meta.category, genderSlug);
    const priceText =
      meta.price !== undefined
        ? `₹${new Intl.NumberFormat('en-IN', {
            maximumFractionDigits: meta.price % 1 === 0 ? 0 : 2,
          }).format(meta.price)}`
        : '';
    const baseLabel = categoryContext ? `${meta.name} - ${categoryContext}` : meta.name;
    const fullWithPrice = priceText ? `${baseLabel} (${priceText})` : baseLabel;
    pageTitle =
      fullWithPrice.length <= 68
        ? `${fullWithPrice} | Glamour Galleria`
        : priceText && `${meta.name} (${priceText})`.length <= 68
          ? `${meta.name} (${priceText}) | Glamour Galleria`
          : `${meta.name} | Glamour Galleria`;
    ogTitle = priceText ? `${meta.name} (${priceText})` : meta.name;
    description = meta.description;
    ogType = 'product';
    resolvedImageList = meta.images.length > 0 ? meta.images : [fallbackImgObj];

    const inStock = meta.stockQty === undefined || Number(meta.stockQty) > 0;
    const availabilitySchema = inStock
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock';
    availabilityOg = inStock ? 'in stock' : 'out of stock';

    jsonLdPayload = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: meta.name,
      image: resolvedImageList.map((img) => img.url),
      description,
      sku: meta.id,
      productID: meta.id,
      category: categoryContext,
      brand: {
        '@type': 'Brand',
        name: 'Glamour Galleria',
      },
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        priceCurrency: 'INR',
        ...(meta.price !== undefined ? { price: meta.price.toFixed(2) } : {}),
        itemCondition: 'https://schema.org/NewCondition',
        availability: availabilitySchema,
      },
    };
  } else if (browse && (browse.gender !== 'ALL' || browse.category !== 'ALL')) {
    const browseSeo = buildBrowseMetaFromContext(browse, origin);
    pageTitle = browseSeo.title;
    ogTitle = browseSeo.title;
    description = browseSeo.description;
    canonicalUrl = browseSeo.canonicalUrl;
    jsonLdPayload = browseSeo.jsonLd;
  }

  const primaryImage = resolvedImageList[0];
  const extraImages = resolvedImageList.slice(1);

  let structuredDataLine = '';
  try {
    structuredDataLine = `    <script id="gg-seo-jsonld" type="application/ld+json">${JSON.stringify(
      jsonLdPayload
    ).replace(/</g, '\\u003c')}</script>`;
  } catch {
    structuredDataLine = '';
  }

  const buildOgImageTags = (img: ResolvedProductImage, includeAlt: boolean): string[] => [
    `    <meta property="og:image" content="${escapeHtmlAttr(img.url)}" />`,
    `    <meta property="og:image:secure_url" content="${escapeHtmlAttr(img.url)}" />`,
    ...(img.type
      ? [`    <meta property="og:image:type" content="${escapeHtmlAttr(img.type)}" />`]
      : []),
    ...(img.width && img.height
      ? [
          `    <meta property="og:image:width" content="${img.width}" />`,
          `    <meta property="og:image:height" content="${img.height}" />`,
        ]
      : []),
    ...(includeAlt
      ? [`    <meta property="og:image:alt" content="${escapeHtmlAttr(ogTitle)}" />`]
      : []),
  ];

  const tags = [
    `    <title>${escapeHtmlAttr(pageTitle)}</title>`,
    `    <meta name="robots" content="index, follow" />`,
    `    <meta name="description" content="${escapeHtmlAttr(description)}" />`,
    `    <link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `    <meta property="og:locale" content="en_IN" />`,
    `    <meta property="og:site_name" content="Glamour Galleria" />`,
    `    <meta property="og:title" content="${escapeHtmlAttr(ogTitle)}" />`,
    `    <meta property="og:description" content="${escapeHtmlAttr(description)}" />`,
    `    <meta property="og:type" content="${ogType}" />`,
    `    <meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    ...(meta && meta.price !== undefined
      ? [
          `    <meta property="product:price:amount" content="${meta.price.toFixed(2)}" />`,
          `    <meta property="product:price:currency" content="INR" />`,
          `    <meta property="product:availability" content="${availabilityOg}" />`,
        ]
      : meta
        ? [`    <meta property="product:availability" content="${availabilityOg}" />`]
        : []),
    ...buildOgImageTags(primaryImage, true),
    ...extraImages.flatMap((img) => buildOgImageTags(img, false)),
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    `    <meta name="twitter:title" content="${escapeHtmlAttr(ogTitle)}" />`,
    `    <meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtmlAttr(primaryImage.url)}" />`,
    `    <meta name="twitter:image:alt" content="${escapeHtmlAttr(ogTitle)}" />`,
  ];

  if (structuredDataLine) tags.push(structuredDataLine);

  const fullBlock = tags.join('\n');

  if (/<meta[^>]+charset=[^>]*>/i.test(cleaned)) {
    return cleaned.replace(
      /<meta[^>]+charset=[^>]*>/i,
      (match) => `${match}\n${fullBlock}`
    );
  }
  if (/<head[^>]*>/i.test(cleaned)) {
    return cleaned.replace(/<head[^>]*>/i, (match) => `${match}\n${fullBlock}`);
  }
  if (cleaned.includes('</head>')) {
    return cleaned.replace('</head>', `${fullBlock}\n  </head>`);
  }
  return `${fullBlock}\n${cleaned}`;
}

function getRequestOrigin(req: VercelRequest): string {
  try {
    const rawHostHeader = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
    const firstHost = (Array.isArray(rawHostHeader) ? rawHostHeader[0] : rawHostHeader) || '';
    const host = String(firstHost).split(',')[0].trim();
    if (!host || !/^[a-zA-Z0-9.-]+(:\d+)?$/.test(host)) {
      return DEFAULT_SITE_URL;
    }
    const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const rawProtoHeader = req?.headers?.['x-forwarded-proto'];
    const firstProto = (Array.isArray(rawProtoHeader) ? rawProtoHeader[0] : rawProtoHeader) || '';
    const rawProto = String(firstProto).split(',')[0].trim().toLowerCase() || (isLocalHost ? 'http' : 'https');
    const proto = !isLocalHost ? 'https' : rawProto === 'http' ? 'http' : 'https';
    return `${proto}://${host}`;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function safeParseRequestUrl(rawUrl: string | undefined, origin: string): URL | null {
  try {
    return new URL(rawUrl || '/', origin);
  } catch {
    try {
      return new URL('/', DEFAULT_SITE_URL);
    } catch {
      return null;
    }
  }
}

function parseBrowseContext(parsedUrl: URL | null): BrowseSeoContext | null {
  if (!parsedUrl) return null;
  const pathname = parsedUrl.pathname || '/';
  const subCategory = (parsedUrl.searchParams.get('sub') || '').trim() || 'ALL';
  const shopMatch = pathname.match(/^\/shop\/(.+?)\/?$/i);

  let gender: 'ALL' | 'women' | 'men' | 'unisex' = 'ALL';
  let category = 'ALL';

  if (shopMatch) {
    const segments = shopMatch[1]
      .split('/')
      .map((s) => safeDecodeURIComponent(s).trim())
      .filter(Boolean);
    if (segments.length >= 1) {
      const first = segments[0].toLowerCase();
      if (first === 'category' && segments[1]) {
        category = matchCategoryName(segments[1]);
      } else if (first === 'women' || first === 'men' || first === 'unisex') {
        gender = first;
        if (segments[1]) {
          category = matchCategoryName(segments[1]);
        }
      } else {
        category = matchCategoryName(segments[0]);
      }
    }
    return { gender, category, subCategory };
  }

  const qGender = (parsedUrl.searchParams.get('gender') || '').trim().toLowerCase();
  const qCat = (parsedUrl.searchParams.get('category') || '').trim();
  if (qGender === 'women' || qGender === 'men' || qGender === 'unisex') {
    gender = qGender;
  }
  if (qCat) {
    category = matchCategoryName(qCat);
  }
  if (gender !== 'ALL' || category !== 'ALL') {
    return { gender, category, subCategory };
  }
  return null;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  const origin = getRequestOrigin(req);
  try {
    const parsedUrl = safeParseRequestUrl(req?.url, origin);

    const queryObj = (req?.query && typeof req.query === 'object' ? req.query : {}) as Record<
      string,
      string | string[] | undefined
    >;
    const queryProduct = Array.isArray(queryObj.product)
      ? queryObj.product[0]
      : queryObj.product;
    const querySlug = Array.isArray(queryObj.slug)
      ? queryObj.slug[0]
      : queryObj.slug;

    const urlProduct = parsedUrl?.searchParams.get('product') || '';
    const pathMatch = (parsedUrl?.pathname || '').match(/^\/product\/(.+?)\/?$/i);
    const pathSegments = pathMatch
      ? pathMatch[1]
          .split('/')
          .map((s) => safeDecodeURIComponent(s).trim())
          .filter(Boolean)
      : [];
    const pathSlug = pathSegments.length > 0 ? pathSegments[pathSegments.length - 1] : '';

    const isGgMessageHost = isStandaloneGgMessageOrigin(origin);
    const productKey = isGgMessageHost
      ? ''
      : String(queryProduct || urlProduct || querySlug || pathSlug || '').trim();
    const browseCtx =
      isGgMessageHost || productKey ? null : parseBrowseContext(parsedUrl);

    const [baseHtml, resolved] = await Promise.all([
      getHtmlTemplate(origin),
      isGgMessageHost
        ? Promise.resolve({
            product: null,
            fallbackLogoUrl: `${origin}${GG_MESSAGE_OG_IMAGE_PATH}`,
          })
        : productKey
          ? resolveProductByKey(productKey, origin)
          : resolveStoreLogoFallback(origin).then((fallbackLogoUrl) => ({
              product: null,
              fallbackLogoUrl,
            })),
    ]);

    const html = injectMetaTags(
      baseHtml,
      resolved.product,
      browseCtx,
      origin,
      resolved.fallbackLogoUrl
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Cache-Control',
      isGgMessageHost
        ? 'no-cache, no-store, must-revalidate'
        : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'
    );
    if (isGgMessageHost) {
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    if (String(req?.method || 'GET').toUpperCase() === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.status(200).send(html);
  } catch (err) {
    console.error('[api/product-page] handler error, serving default fallback:', err);
    try {
      const baseHtml = await getHtmlTemplate(origin).catch(() => getMinimalFallbackHtml());
      const fallbackHtml = injectMetaTags(
        baseHtml,
        null,
        null,
        origin,
        `${origin}${DEFAULT_IMAGE_PATH}`
      );
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.status(200).send(fallbackHtml);
    } catch {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(200).send(getMinimalFallbackHtml());
    }
  }
}
