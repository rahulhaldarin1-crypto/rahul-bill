import type { VercelRequest, VercelResponse } from '@vercel/node';

const FIREBASE_PROJECT_ID =
  (
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    'rahul-bill'
  ).trim() || 'rahul-bill';

const STOREFRONT_BASE_URL = 'https://glamourgalleria.top';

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

function toIsoDateOnly(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const match = clean.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = Date.parse(clean);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toISOString().slice(0, 10);
}

function isLiveStorefrontProduct(fields: Record<string, unknown>): boolean {
  const sellerId = readFirestoreStringField(fields, 'sellerId');
  if (!sellerId || sellerId.toLowerCase() === 'admin') {
    return true;
  }
  const approval = readFirestoreStringField(fields, 'sellerApprovalStatus').toLowerCase();
  if (!approval) return true;
  return approval === 'approved';
}

async function fetchLiveProductEntries(): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  const seenUrls = new Set<string>();
  let pageToken = '';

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
      if (!isLiveStorefrontProduct(fields)) continue;

      const docNameId =
        typeof doc.name === 'string' ? doc.name.split('/').pop() || '' : '';
      const rawId = (
        readFirestoreStringField(fields, 'id') || docNameId
      ).trim();
      if (!rawId) continue;

      const storefrontId = /^cat-/i.test(rawId) ? rawId : `cat-${rawId}`;
      const loc = `${STOREFRONT_BASE_URL}/?product=${encodeURIComponent(storefrontId)}`;
      if (seenUrls.has(loc)) continue;
      seenUrls.add(loc);

      const lastmod =
        toIsoDateOnly(readFirestoreStringField(fields, 'updatedAt')) ||
        toIsoDateOnly(readFirestoreStringField(fields, 'createdAt')) ||
        toIsoDateOnly(doc.updateTime);

      entries.push({
        loc,
        lastmod: lastmod || undefined,
        changefreq: 'daily',
        priority: '0.8',
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return entries;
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

  const todayIso = new Date().toISOString().slice(0, 10);
  const homeEntry: SitemapEntry = {
    loc: `${STOREFRONT_BASE_URL}/`,
    lastmod: todayIso,
    changefreq: 'daily',
    priority: '1.0',
  };

  let entries: SitemapEntry[] = [homeEntry];
  try {
    const productEntries = await fetchLiveProductEntries();
    if (productEntries.length > 0) {
      entries = [homeEntry, ...productEntries];
    }
  } catch (err) {
    console.warn(
      '[api/sitemap] Falling back to homepage sitemap due to Firestore error:',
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
