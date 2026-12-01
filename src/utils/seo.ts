import { ProductAudience } from '../types/business';
import {
  ALL_PRESET_PRODUCT_CATEGORIES,
  formatCurrency,
  inferProductAudience,
} from './calculations';

export type StorefrontGenderFilter = 'ALL' | 'women' | 'men' | 'unisex';
export type StorefrontGenderSlug = 'women' | 'men' | 'unisex';

export const DEFAULT_STOREFRONT_ORIGIN = 'https://glamourgalleria.top';
export const DEFAULT_STOREFRONT_TITLE = 'Glamour Galleria - Online Shopping';
export const DEFAULT_STOREFRONT_DESCRIPTION =
  "Shop Women's sarees, kurtis, jewellery, Men's apparel & Unisex perfumes at Glamour Galleria. Great prices, quality styles & fast delivery.";

export function slugifySeoSegment(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' ')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function audienceToGenderSlug(
  audience?: ProductAudience | string,
  category?: string
): StorefrontGenderSlug {
  const cleanAudience = String(audience || '').trim().toLowerCase();
  if (cleanAudience === 'men') return 'men';
  if (cleanAudience === 'both / unisex' || cleanAudience === 'unisex') {
    return 'unisex';
  }
  if (cleanAudience === 'women') return 'women';

  const inferred = inferProductAudience({ category });
  if (inferred === 'Men') return 'men';
  if (inferred === 'Both / Unisex') return 'unisex';
  return 'women';
}

export function genderSlugToLabel(gender: StorefrontGenderSlug | StorefrontGenderFilter): string {
  if (gender === 'women') return 'Women';
  if (gender === 'men') return 'Men';
  if (gender === 'unisex') return 'Unisex';
  return 'All';
}

export function formatCategoryDisplayContext(
  category?: string,
  audienceOrGender?: ProductAudience | StorefrontGenderFilter | string
): string {
  const cleanCategory = String(category || '').trim();
  const rawGender = String(audienceOrGender || '').trim().toLowerCase();
  const genderSlug: StorefrontGenderSlug | '' =
    rawGender === 'women'
      ? 'women'
      : rawGender === 'men'
        ? 'men'
        : rawGender === 'both / unisex' || rawGender === 'unisex'
          ? 'unisex'
          : '';

  if (!cleanCategory) {
    if (genderSlug === 'women') return "Women's Fashion";
    if (genderSlug === 'men') return "Men's Fashion";
    if (genderSlug === 'unisex') return 'Unisex Lifestyle & Gifts';
    return 'Fashion & Lifestyle';
  }

  if (!genderSlug) return cleanCategory;

  const catLower = cleanCategory.toLowerCase();
  if (genderSlug === 'women') {
    if (catLower.includes('women') || catLower.includes('bridal') || catLower.includes('maternity')) {
      return cleanCategory;
    }
    return `Women's ${cleanCategory}`;
  }
  if (genderSlug === 'men') {
    if (catLower.includes('men')) return cleanCategory;
    return `Men's ${cleanCategory}`;
  }
  if (catLower.includes('unisex')) return cleanCategory;
  return `Unisex ${cleanCategory}`;
}

export function buildProductSlugSegment(name: string, id: string): string {
  const cleanId = String(id || '').trim();
  const nameSlug = slugifySeoSegment(name) || 'product';
  if (!cleanId) return nameSlug;
  return `${nameSlug}--${cleanId}`;
}

export function extractProductKeyParts(rawSegment: string): {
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

export function buildProductPath(product: {
  id: string;
  name: string;
  audience?: ProductAudience | string;
  category?: string;
}): string {
  const genderSlug = audienceToGenderSlug(product.audience, product.category);
  const categorySlug = slugifySeoSegment(product.category || '') || 'collection';
  const productSlug = buildProductSlugSegment(product.name, product.id);
  return `/product/${encodeURIComponent(genderSlug)}/${encodeURIComponent(categorySlug)}/${encodeURIComponent(productSlug)}`;
}

export function buildBrowsePath(params: {
  gender?: StorefrontGenderFilter;
  category?: string;
  subCategory?: string;
}): string {
  const gender = params.gender || 'ALL';
  const category = String(params.category || 'ALL').trim() || 'ALL';
  const subCategory = String(params.subCategory || 'ALL').trim() || 'ALL';

  let basePath = '/';
  if (gender !== 'ALL' && category !== 'ALL') {
    const catSlug = slugifySeoSegment(category);
    basePath = catSlug ? `/shop/${gender}/${catSlug}` : `/shop/${gender}`;
  } else if (gender !== 'ALL') {
    basePath = `/shop/${gender}`;
  } else if (category !== 'ALL') {
    const catSlug = slugifySeoSegment(category);
    basePath = catSlug ? `/shop/category/${catSlug}` : '/';
  }

  if (category !== 'ALL' && subCategory !== 'ALL' && basePath !== '/') {
    return `${basePath}?sub=${encodeURIComponent(subCategory)}`;
  }
  return basePath;
}

export function matchCategoryBySlugOrName(
  rawValue: string,
  knownCategories: readonly string[] = ALL_PRESET_PRODUCT_CATEGORIES
): string {
  const clean = String(rawValue || '').trim();
  if (!clean || clean.toUpperCase() === 'ALL') return 'ALL';
  const lower = clean.toLowerCase();
  const targetSlug = slugifySeoSegment(clean);

  for (const cat of knownCategories) {
    if (cat.toLowerCase() === lower || slugifySeoSegment(cat) === targetSlug) {
      return cat;
    }
  }
  return 'ALL';
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export interface ParsedStorefrontUrl {
  productKey: string;
  extractedId: string;
  extractedSlug: string;
  gender: StorefrontGenderFilter;
  category: string;
  subCategory: string;
  categorySlugRaw: string;
}

export function parseStorefrontUrl(
  urlOrPath: string,
  knownCategories: readonly string[] = ALL_PRESET_PRODUCT_CATEGORIES
): ParsedStorefrontUrl {
  let pathname = '/';
  let searchParams = new URLSearchParams();

  try {
    const parsed = new URL(urlOrPath, DEFAULT_STOREFRONT_ORIGIN);
    pathname = parsed.pathname || '/';
    searchParams = parsed.searchParams;
  } catch {
    const [p, q] = String(urlOrPath || '/').split('?');
    pathname = p || '/';
    if (q) searchParams = new URLSearchParams(q);
  }

  let productKey = (searchParams.get('product') || '').trim();
  let gender: StorefrontGenderFilter = 'ALL';
  let category = 'ALL';
  let subCategory = (searchParams.get('sub') || '').trim() || 'ALL';
  let categorySlugRaw = '';

  const productMatch = pathname.match(/^\/product\/(.+?)\/?$/i);
  if (!productKey && productMatch) {
    const segments = productMatch[1]
      .split('/')
      .map((s) => safeDecode(s).trim())
      .filter(Boolean);
    if (segments.length > 0) {
      productKey = segments[segments.length - 1];
    }
  }

  const rawGenderQuery = (searchParams.get('gender') || '').trim().toLowerCase();
  if (rawGenderQuery === 'women' || rawGenderQuery === 'men' || rawGenderQuery === 'unisex') {
    gender = rawGenderQuery;
  }

  const rawCatQuery = (searchParams.get('category') || '').trim();
  if (rawCatQuery) {
    category = matchCategoryBySlugOrName(rawCatQuery, knownCategories);
    categorySlugRaw = slugifySeoSegment(rawCatQuery);
  }

  const shopMatch = pathname.match(/^\/shop\/(.+?)\/?$/i);
  if (shopMatch) {
    const segments = shopMatch[1]
      .split('/')
      .map((s) => safeDecode(s).trim())
      .filter(Boolean);

    if (segments.length >= 1) {
      const first = segments[0].toLowerCase();
      if (first === 'category' && segments[1]) {
        categorySlugRaw = slugifySeoSegment(segments[1]);
        category = matchCategoryBySlugOrName(segments[1], knownCategories);
      } else if (first === 'women' || first === 'men' || first === 'unisex') {
        gender = first;
        if (segments[1]) {
          categorySlugRaw = slugifySeoSegment(segments[1]);
          category = matchCategoryBySlugOrName(segments[1], knownCategories);
        }
      } else {
        categorySlugRaw = slugifySeoSegment(segments[0]);
        category = matchCategoryBySlugOrName(segments[0], knownCategories);
      }
    }
  }

  const keyParts = extractProductKeyParts(productKey);

  return {
    productKey: keyParts.rawKey,
    extractedId: keyParts.extractedId,
    extractedSlug: keyParts.extractedSlug,
    gender,
    category,
    subCategory,
    categorySlugRaw,
  };
}

export function clampSeoDescription(text: string, maxLen = 160): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 3).trim();
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > maxLen * 0.65 ? sliced.slice(0, lastSpace) : sliced;
  return `${cutoff.replace(/[,.;:\-–—]+$/, '').trim()}...`;
}

export function buildProductSeoMeta(params: {
  id: string;
  name: string;
  category?: string;
  audience?: ProductAudience | string;
  price?: number;
  description?: string;
  stockQty?: number;
  images: string[];
  origin: string;
  currencySymbol?: string;
  ratingAvg?: number;
  ratingCount?: number;
}): {
  title: string;
  ogTitle: string;
  description: string;
  canonicalUrl: string;
  availabilitySchema: 'https://schema.org/InStock' | 'https://schema.org/OutOfStock';
  availabilityOg: 'in stock' | 'out of stock';
  jsonLd: Record<string, unknown>;
} {
  const name = String(params.name || 'Product').trim();
  const category = String(params.category || '').trim();
  const genderSlug = audienceToGenderSlug(params.audience, category);
  const categoryContext = formatCategoryDisplayContext(category, genderSlug);
  const sym = params.currencySymbol || '₹';
  const numericPrice = Number(params.price);
  const hasValidPrice = Number.isFinite(numericPrice) && numericPrice > 0;
  const formattedPrice = hasValidPrice ? formatCurrency(numericPrice, sym) : '';
  const inStock = params.stockQty === undefined || Number(params.stockQty) > 0;
  const availabilitySchema = inStock
    ? 'https://schema.org/InStock'
    : 'https://schema.org/OutOfStock';
  const availabilityOg = inStock ? 'in stock' : 'out of stock';

  const canonicalPath = buildProductPath({
    id: params.id,
    name,
    audience: params.audience,
    category,
  });
  const canonicalUrl = `${params.origin}${canonicalPath}`;

  // Build descriptive, branded <title> including product name, gender/category, and price
  const titleParts = [name];
  if (categoryContext) titleParts.push(categoryContext);
  const baseLabel = titleParts.join(' - ');
  const fullWithPrice = formattedPrice ? `${baseLabel} (${formattedPrice})` : baseLabel;
  const title =
    fullWithPrice.length <= 68
      ? `${fullWithPrice} | Glamour Galleria`
      : formattedPrice && `${name} (${formattedPrice})`.length <= 68
        ? `${name} (${formattedPrice}) | Glamour Galleria`
        : `${name} | Glamour Galleria`;

  const cleanedDesc = String(params.description || '').replace(/\s+/g, ' ').trim();
  const stockPhrase = inStock ? 'In stock' : 'Currently out of stock';
  const rawDesc = cleanedDesc
    ? `${name} (${categoryContext}${formattedPrice ? `, ${formattedPrice}` : ''}) at Glamour Galleria. ${stockPhrase}. ${cleanedDesc}`
    : `Buy ${name} in ${categoryContext}${formattedPrice ? ` for ${formattedPrice}` : ''} at Glamour Galleria. ${stockPhrase} with pan-India delivery & easy ordering.`;
  const description = clampSeoDescription(rawDesc, 160);

  const schemaDesc = cleanedDesc
    ? clampSeoDescription(`${name} (${categoryContext}). ${cleanedDesc}`, 300)
    : description;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    image: params.images,
    description: schemaDesc,
    sku: params.id,
    productID: params.id,
    ...(category ? { category: categoryContext } : {}),
    brand: {
      '@type': 'Brand',
      name: 'Glamour Galleria',
    },
    ...(hasValidPrice
      ? {
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: 'INR',
            price: numericPrice.toFixed(2),
            itemCondition: 'https://schema.org/NewCondition',
            availability: availabilitySchema,
          },
        }
      : {
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: 'INR',
            availability: availabilitySchema,
          },
        }),
    ...(params.ratingAvg && params.ratingCount && params.ratingCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(params.ratingAvg.toFixed(1)),
            reviewCount: params.ratingCount,
          },
        }
      : {}),
  };

  return {
    title,
    ogTitle: formattedPrice ? `${name} (${formattedPrice})` : name,
    description,
    canonicalUrl,
    availabilitySchema,
    availabilityOg,
    jsonLd,
  };
}

export function buildCategorySeoMeta(params: {
  gender: StorefrontGenderFilter;
  category: string;
  subCategory?: string;
  origin: string;
  itemCount?: number;
  minPrice?: number;
  currencySymbol?: string;
}): {
  title: string;
  description: string;
  canonicalUrl: string;
  jsonLd: Record<string, unknown>;
} {
  const gender = params.gender || 'ALL';
  const category = String(params.category || 'ALL').trim() || 'ALL';
  const subCategory = String(params.subCategory || 'ALL').trim() || 'ALL';
  const sym = params.currencySymbol || '₹';

  const canonicalPath = buildBrowsePath({ gender, category, subCategory });
  const canonicalUrl = `${params.origin}${canonicalPath}`;

  let contextTitle = 'Shop Collection';
  let contextDescTarget = 'trending fashion & lifestyle products';

  if (category !== 'ALL') {
    const baseCategory =
      gender !== 'ALL'
        ? formatCategoryDisplayContext(category, gender)
        : category;
    contextTitle =
      subCategory !== 'ALL' ? `${subCategory} - ${baseCategory}` : baseCategory;
    contextDescTarget =
      subCategory !== 'ALL'
        ? `${subCategory} in ${baseCategory}`
        : `${baseCategory} styles`;
  } else if (gender === 'women') {
    contextTitle = "Women's Fashion, Ethnic Wear & Beauty";
    contextDescTarget = "Women's sarees, kurtis, tops, jewellery & cosmetics";
  } else if (gender === 'men') {
    contextTitle = "Men's Fashion, Shirts & Accessories";
    contextDescTarget = "Men's shirts, t-shirts, trousers, jackets & watches";
  } else if (gender === 'unisex') {
    contextTitle = 'Unisex Accessories, Perfumes & Gifts';
    contextDescTarget = 'Unisex perfumes, sunglasses, bags & skincare';
  }

  const title = `${contextTitle} | Glamour Galleria`;
  const hasStats = typeof params.itemCount === 'number' && params.itemCount > 0;
  const minPriceStr =
    typeof params.minPrice === 'number' && params.minPrice > 0
      ? formatCurrency(params.minPrice, sym)
      : '';

  const rawDesc =
    hasStats && minPriceStr
      ? `Shop ${params.itemCount} ${contextDescTarget} starting at ${minPriceStr} on Glamour Galleria. Curated styles, great value & fast delivery across India.`
      : `Explore ${contextDescTarget} online at Glamour Galleria. Trendy quality fashion, affordable prices & fast doorstep delivery.`;
  const description = clampSeoDescription(rawDesc, 160);

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description,
    url: canonicalUrl,
    isPartOf: {
      '@type': 'WebSite',
      name: 'Glamour Galleria',
      url: `${params.origin}/`,
    },
  };

  return {
    title,
    description,
    canonicalUrl,
    jsonLd,
  };
}

export function buildHomeSeoMeta(params: {
  origin: string;
  businessName?: string;
}): {
  title: string;
  description: string;
  canonicalUrl: string;
  jsonLd: Record<string, unknown>;
} {
  const brand = String(params.businessName || '').trim() || 'Glamour Galleria';
  const title = `${brand} - Online Shopping`;
  const description = DEFAULT_STOREFRONT_DESCRIPTION;
  const canonicalUrl = `${params.origin}/`;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: brand,
    url: canonicalUrl,
    description,
    priceRange: '₹₹',
  };

  return {
    title,
    description,
    canonicalUrl,
    jsonLd,
  };
}

export interface SeoImageProductLike {
  name?: string;
  title?: string;
  gender?: string;
  audience?: ProductAudience | string;
  category?: string;
  color?: string;
  colour?: string;
  variant?: string;
  size?: string;
  image?: string;
  images?: string[];
  imageDataUrl?: string;
  imageDataUrls?: string[];
  selectedImageUrl?: string;
}

export function normalizeProductGender(gender?: string | null): string {
  const value = String(gender || '').trim().toLowerCase();
  if (value === 'men' || value === 'man' || value === 'male') return 'Men';
  if (value === 'women' || value === 'woman' || value === 'female') return 'Women';
  if (
    value === 'both / unisex' ||
    value === 'unisex' ||
    value === 'both'
  ) {
    return 'Both / Unisex';
  }
  return gender ? String(gender).trim() : '';
}

/**
 * Generates descriptive alt text for existing products that have images.
 * Combines product name, gender ("Women", "Men", "Both / Unisex"),
 * category, and color/variant when available.
 */
export function buildProductImageAlt(
  product: SeoImageProductLike = {},
  imageIndex = 0,
  totalImages = 1
): string {
  const hasImages =
    Boolean(product.image || product.imageDataUrl || product.selectedImageUrl) ||
    (Array.isArray(product.images) && product.images.length > 0) ||
    (Array.isArray(product.imageDataUrls) && product.imageDataUrls.length > 0);

  if (!hasImages) {
    return '';
  }

  const name = String(product.name || product.title || 'Product').trim();
  const rawGender =
    product.gender ??
    product.audience ??
    (product.category ? inferProductAudience({ category: product.category }) : '');
  const gender = normalizeProductGender(rawGender);
  const category = String(product.category || '').trim();
  const colorOrVariant = String(
    product.color || product.colour || product.variant || product.size || ''
  ).trim();

  const details = [gender, category, colorOrVariant].filter(Boolean);
  const baseAlt = details.length > 0 ? `${name} - ${details.join(' ')}` : name;

  return totalImages > 1 ? `${baseAlt} (View ${imageIndex + 1})` : baseAlt;
}

export function getStorefrontImageProps(
  product: SeoImageProductLike = {},
  src = '',
  index = 0,
  total = 1
): {
  src: string;
  alt: string;
  loading: 'eager' | 'lazy';
  decoding: 'async';
} {
  return {
    src,
    alt: buildProductImageAlt(product, index, total),
    loading: index === 0 ? 'eager' : 'lazy',
    decoding: 'async',
  };
}

