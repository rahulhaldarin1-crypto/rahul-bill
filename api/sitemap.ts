import type { VercelRequest, VercelResponse } from '@vercel/node';

const FIREBASE_PROJECT_ID =
  (
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    'rahul-bill'
  ).trim() || 'rahul-bill';

const STOREFRONT_BASE_URL = 'https://glamourgalleria.top';

const ROBOTS_TXT = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /admin',
  'Disallow: /*mode=admin*',
  '',
  'Sitemap: https://glamourgalleria.top/sitemap.xml',
  '',
].join('\n');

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

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq: string;
  priority: string;
}

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugifySeoSegment(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' ')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

function buildCleanProductUrl(params: {
  id: string;
  name: string;
  audience?: string;
  category?: string;
}): string {
  const genderSlug = resolveGenderSlug(params.audience, params.category);
  const categorySlug = slugifySeoSegment(params.category || '') || 'collection';
  const productSlug = slugifySeoSegment(params.name) || 'product';
  const slugSegment = `${productSlug}--${params.id}`;
  return `${STOREFRONT_BASE_URL}/product/${encodeURIComponent(genderSlug)}/${encodeURIComponent(categorySlug)}/${encodeURIComponent(slugSegment)}`;
}

function readFirestoreStringField(
  fields: Record<string, unknown>,
  key: string
): string {
  const entry = fields[key];
  if (!entry || typeof entry !== 'object') return '';
  const obj = entry as Record<string, unknown>;
  if (typeof obj.stringValue === 'string') return obj.stringValue.trim();
  if (typeof obj.timestampValue === 'string') return obj.timestampValue.trim();
  return '';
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
      (v.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

function toIsoDateOnly(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const match = clean.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = Date.parse(clean);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toISOString().slice(0, 10);
}

function isLiveStorefrontProduct(sellerId?: string, approvalRaw?: string): boolean {
  const sid = String(sellerId || '').trim();
  if (!sid || sid.toLowerCase() === 'admin') {
    return true;
  }
  const approval = String(approvalRaw || '').trim().toLowerCase();
  if (!approval) return true;
  return approval === 'approved';
}

async function fetchStorefrontEntries(todayIso: string): Promise<SitemapEntry[]> {
  const genderUrls: SitemapEntry[] = [
    {
      loc: `${STOREFRONT_BASE_URL}/shop/women`,
      lastmod: todayIso,
      changefreq: 'daily',
      priority: '0.9',
    },
    {
      loc: `${STOREFRONT_BASE_URL}/shop/men`,
      lastmod: todayIso,
      changefreq: 'daily',
      priority: '0.9',
    },
    {
      loc: `${STOREFRONT_BASE_URL}/shop/unisex`,
      lastmod: todayIso,
      changefreq: 'daily',
      priority: '0.9',
    },
  ];

  const categoryEntries: SitemapEntry[] = [];
  const productEntries: SitemapEntry[] = [];
  const seenCategoryUrls = new Set<string>();
  const seenProductUrls = new Set<string>();

  const registerCategoryRoutes = (
    genderSlug: 'women' | 'men' | 'unisex',
    categoryRaw: string,
    lastmod?: string
  ) => {
    const catSlug = slugifySeoSegment(categoryRaw);
    if (!catSlug) return;
    const genderCatLoc = `${STOREFRONT_BASE_URL}/shop/${encodeURIComponent(genderSlug)}/${encodeURIComponent(catSlug)}`;
    if (!seenCategoryUrls.has(genderCatLoc)) {
      seenCategoryUrls.add(genderCatLoc);
      categoryEntries.push({
        loc: genderCatLoc,
        lastmod: lastmod || todayIso,
        changefreq: 'daily',
        priority: '0.85',
      });
    }
    const catLoc = `${STOREFRONT_BASE_URL}/shop/category/${encodeURIComponent(catSlug)}`;
    if (!seenCategoryUrls.has(catLoc)) {
      seenCategoryUrls.add(catLoc);
      categoryEntries.push({
        loc: catLoc,
        lastmod: lastmod || todayIso,
        changefreq: 'daily',
        priority: '0.85',
      });
    }
  };

  // Fetch settings/business in parallel to capture custom viewPanel shopping items if any
  const settingsController = new AbortController();
  const settingsTimeout = setTimeout(() => settingsController.abort(), 5000);
  const settingsPromise = fetch(
    `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/business`,
    { headers: { Accept: 'application/json' }, signal: settingsController.signal }
  )
    .then(async (r) => (r.ok ? await r.json() : null))
    .catch(() => null)
    .finally(() => clearTimeout(settingsTimeout));

  let includeCatalogProducts = true;
  let pageToken = '';

  const settingsData = (await settingsPromise) as {
    fields?: Record<string, unknown>;
    updateTime?: string;
  } | null;

  if (settingsData?.fields) {
    const viewPanel = decodeFirestoreValue(settingsData.fields.viewPanel) as
      | Record<string, unknown>
      | undefined;
    const shopping =
      viewPanel?.shopping && typeof viewPanel.shopping === 'object'
        ? (viewPanel.shopping as Record<string, unknown>)
        : undefined;
    if (shopping && shopping.includeCatalogProducts === false) {
      includeCatalogProducts = false;
    }
    const customItems = Array.isArray(shopping?.items) ? shopping.items : [];
    for (const rawItem of customItems) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      if (
        !isLiveStorefrontProduct(
          String(item.sellerId || ''),
          String(item.sellerApprovalStatus || '')
        )
      ) {
        continue;
      }
      const itemId = String(item.id || '').trim();
      const itemName = String(item.name || '').trim();
      if (!itemId || !itemName) continue;
      const itemCat = String(item.category || '').trim() || "Women's Clothing";
      const itemAudience = String(item.audience || '').trim();
      const genderSlug = resolveGenderSlug(itemAudience, itemCat);
      const lastmod = toIsoDateOnly(settingsData.updateTime) || todayIso;

      registerCategoryRoutes(genderSlug, itemCat, lastmod);
      const loc = buildCleanProductUrl({
        id: itemId,
        name: itemName,
        audience: itemAudience,
        category: itemCat,
      });
      if (!seenProductUrls.has(loc)) {
        seenProductUrls.add(loc);
        productEntries.push({
          loc,
          lastmod,
          changefreq: 'daily',
          priority: '0.8',
        });
      }
    }
  }

  if (includeCatalogProducts) {
    for (let page = 0; page < 10; page += 1) {
      const queryPath = pageToken
        ? `products?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
        : 'products?pageSize=300';
      const endpoint = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${queryPath}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      let resp: Response;
      try {
        resp = await fetch(endpoint, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      if (!resp.ok) {
        throw new Error(`Firestore HTTP ${resp.status}`);
      }

      const data = (await resp.json()) as {
        documents?: Array<{
          name?: string;
          updateTime?: string;
          fields?: Record<string, unknown>;
        }>;
        nextPageToken?: string;
      };

      const docs = Array.isArray(data.documents) ? data.documents : [];
      for (const doc of docs) {
        if (!doc || typeof doc !== 'object') continue;
        const fields =
          doc.fields && typeof doc.fields === 'object' ? doc.fields : {};
        if (
          !isLiveStorefrontProduct(
            readFirestoreStringField(fields, 'sellerId'),
            readFirestoreStringField(fields, 'sellerApprovalStatus')
          )
        ) {
          continue;
        }

        const docNameId =
          typeof doc.name === 'string' ? doc.name.split('/').pop() || '' : '';
        const rawId = (
          readFirestoreStringField(fields, 'id') || docNameId
        ).trim();
        if (!rawId) continue;

        const name = readFirestoreStringField(fields, 'name') || 'Product';
        const category =
          readFirestoreStringField(fields, 'category') || "Women's Clothing";
        const audience = readFirestoreStringField(fields, 'audience');
        const genderSlug = resolveGenderSlug(audience, category);
        const storefrontId = /^cat-/i.test(rawId) ? rawId : `cat-${rawId}`;
        const lastmod =
          toIsoDateOnly(readFirestoreStringField(fields, 'updatedAt')) ||
          toIsoDateOnly(readFirestoreStringField(fields, 'createdAt')) ||
          toIsoDateOnly(doc.updateTime);

        registerCategoryRoutes(genderSlug, category, lastmod);

        const loc = buildCleanProductUrl({
          id: storefrontId,
          name,
          audience,
          category,
        });
        if (seenProductUrls.has(loc)) continue;
        seenProductUrls.add(loc);

        productEntries.push({
          loc,
          lastmod: lastmod || undefined,
          changefreq: 'daily',
          priority: '0.8',
        });
      }

      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
  }

  return [...genderUrls, ...categoryEntries, ...productEntries];
}

function buildSitemapXml(entries: SitemapEntry[]): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) {
      lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    }
    lines.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`);
    lines.push(`    <priority>${escapeXml(entry.priority)}</priority>`);
    lines.push('  </url>');
  }

  lines.push('</urlset>', '');
  return lines.join('\n');
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  const rawType = Array.isArray(req.query?.type) ? req.query?.type[0] : req.query?.type;
  if (String(rawType || '').trim().toLowerCase() === 'robots') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.status(200).send(ROBOTS_TXT);
    return;
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const homeEntry: SitemapEntry = {
    loc: `${STOREFRONT_BASE_URL}/`,
    lastmod: todayIso,
    changefreq: 'daily',
    priority: '1.0',
  };

  let entries: SitemapEntry[] = [
    homeEntry,
    {
      loc: `${STOREFRONT_BASE_URL}/shop/women`,
      lastmod: todayIso,
      changefreq: 'daily',
      priority: '0.9',
    },
    {
      loc: `${STOREFRONT_BASE_URL}/shop/men`,
      lastmod: todayIso,
      changefreq: 'daily',
      priority: '0.9',
    },
    {
      loc: `${STOREFRONT_BASE_URL}/shop/unisex`,
      lastmod: todayIso,
      changefreq: 'daily',
      priority: '0.9',
    },
  ];

  try {
    const storefrontEntries = await fetchStorefrontEntries(todayIso);
    if (storefrontEntries.length > 0) {
      entries = [homeEntry, ...storefrontEntries];
    }
  } catch (err) {
    console.warn(
      '[api/sitemap] Falling back to base storefront sitemap due to Firestore error:',
      err instanceof Error ? err.message : err
    );
  }

  const xml = buildSitemapXml(entries);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    'public, max-age=300, s-maxage=600, stale-while-revalidate=1800'
  );
  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }
  res.status(200).send(xml);
}
