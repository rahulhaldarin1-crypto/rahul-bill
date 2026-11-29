import { GoogleGenAI, Type } from '@google/genai';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import dns from 'node:dns';
import net from 'node:net';
import type { ApiReqLike, ApiResLike } from './fetch-product.ts';

const ALLOWED_PRODUCT_CATEGORIES = [
  "Women's Clothing",
  'Saree',
  'Shoes',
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
] as const;

const CATEGORY_CLASSIFICATION_GUIDE = `
Choose the SINGLE best matching category from the exact allowed list below based on the product photo (and optional filename):
- "Saree": Silk saree, cotton saree, Banarasi saree, Georgette, Organza, Chiffon, ready-to-wear saree.
- "Kurti": Straight kurti, Anarkali, A-line kurti, kurti palazzo set, kurti pant set, ethnic kurti set.
- "Top": Crop top, T-shirt, shirt, tunic, peplum top, blouse, tank top.
- "Bottom Wear": Leggings, jeggings, palazzo, sharara, pant, trousers, denim shorts, jeans, skirt.
- "Women's Clothing": Lehenga, gown, salwar kameez, co-ord set, dress (when not specifically Saree, Kurti, Top, Bottom Wear, Winter, Nightwear, Activewear, Maternity, or Bridal).
- "Bridal & Ethnic Wear": Bridal lehenga, heavy Banarasi wedding set, bridal jewellery set, chooda, kaleere, heavy bridal dupatta.
- "Winter Collection": Sweater, cardigan, shrug, hoodie, sweatshirt, jacket, coat, shawl, chadar, woolen kurti.
- "Nightwear & Loungewear": Night suit, cotton nighty, shorts set, kaftan, slip dress, sleepwear.
- "Activewear & Sportswear": Gym leggings, sports bra, track pant, gym T-shirt, yoga mat.
- "Maternity & Nursing": Maternity kurti, feeding dress, nursing bra, stretch mark cream.
- "Women's Innerwear": Bra, panty, lingerie set, shapewear, camisole.
- "Women's Jewellery": Necklace, choker, earrings, jhumka, bangles, bracelet, ring, anklet, payel, mangalsutra, nose pin, hair clip, gold/silver jewellery.
- "Bags & Wallets": Handbag, sling bag, tote bag, backpack, clutch bag, wallet, cosmetic pouch, card holder.
- "Shoes": Heels, sandals, flats, sneakers, sports shoes, juttis, mojari, boots, wedges.
- "Fashion Accessories": Sunglasses, belt, scarf, stole, dupatta, wristwatch, hair band, scrunchie.
- "Cosmetics": Lipstick, lip gloss, kajal, eyeliner, mascara, eyeshadow, foundation, concealer, compact powder, blush, highlighter, nail polish.
- "Cosmetics & Beauty Products": Makeup kits or beauty sets combining multiple cosmetics/makeup items.
- "Skincare": Facewash, moisturizer, sunscreen, face serum, sheet mask, lip balm, body lotion, scrub.
- "Hair Care & Styling": Shampoo, conditioner, hair oil, hair serum, hair dryer, straightener, curler.
- "Perfumes & Fragrances": Perfume bottle, body mist, roll-on, deodorant, attar.
- "Personal Care & Hygiene": Sanitary pad, menstrual cup, panty liner, intimate wash, razor, hair removal cream.
`.trim();

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;

const BLOCKED_EXACT_HOSTS = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    num = (num << 8) | n;
  }
  return num >>> 0;
}

function isBlockedIp(ip: string): boolean {
  const clean = ip.split('%')[0].toLowerCase();
  if (net.isIPv4(clean)) {
    const n = ipv4ToInt(clean);
    if (n === null) return true;
    const ranges: Array<[number, number]> = [
      [0x00000000, 0x00ffffff],
      [0x0a000000, 0x0affffff],
      [0x64400000, 0x647fffff],
      [0x7f000000, 0x7fffffff],
      [0xa9fe0000, 0xa9feffff],
      [0xac100000, 0xac1fffff],
      [0xc0000200, 0xc00002ff],
      [0xc0a80000, 0xc0a8ffff],
      [0xe0000000, 0xffffffff],
    ];
    return ranges.some(([start, end]) => n >= start && n <= end);
  }
  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
    if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
      return true;
    }
    if (clean.startsWith('::ffff:')) {
      return isBlockedIp(clean.slice(7));
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP/HTTPS image URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_EXACT_HOSTS.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Blocked image host.');
  }
  if (net.isIP(host)) {
    if (isBlockedIp(host)) throw new Error('Blocked private IP address.');
    return parsed;
  }
  const records = await dns.promises.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve image host.');
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error('Blocked private network address.');
    }
  }
  return parsed;
}

async function fetchImageAsBase64(imageUrl: string): Promise<{ data: string; mimeType: string }> {
  const safeUrl = await assertSafePublicUrl(imageUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'image/*,*/*;q=0.8',
      },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch uploaded image (HTTP ${response.status}).`);
    }
    const contentType = String(response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const mimeType = contentType.startsWith('image/') ? contentType : 'image/jpeg';

    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength <= 0) {
      throw new Error('Image content is empty.');
    }
    if (arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      throw new Error('Image exceeds maximum size for auto-detection.');
    }
    return {
      data: Buffer.from(arrayBuf).toString('base64'),
      mimeType,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeDetectedCategory(rawCategory?: string | null): string | null {
  const cleaned = String(rawCategory || '').trim().toLowerCase();
  if (!cleaned) return null;

  for (const cat of ALLOWED_PRODUCT_CATEGORIES) {
    if (cat.toLowerCase() === cleaned) {
      return cat;
    }
  }

  for (const cat of ALLOWED_PRODUCT_CATEGORIES) {
    if (cleaned.includes(cat.toLowerCase()) || cat.toLowerCase().includes(cleaned)) {
      return cat;
    }
  }

  return null;
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('network')
  );
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function handleDetectCategory(
  req: ApiReqLike,
  res: ApiResLike
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'Auto category detection is not configured yet (missing GEMINI_API_KEY).',
    });
    return;
  }

  try {
    const body = (req.body || {}) as {
      imageUrl?: unknown;
      imageBase64?: unknown;
      mimeType?: unknown;
      filename?: unknown;
    };

    const imageUrl = String(body.imageUrl || '').trim();
    const rawBase64 = String(body.imageBase64 || '').trim();
    const rawMimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
    const filename = String(body.filename || '').trim().slice(0, 180);

    let imageDataBase64 = '';
    let imageMimeType = 'image/jpeg';

    if (rawBase64) {
      const stripped = rawBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
      if (stripped.length > 8_000_000) {
        res.status(400).json({ error: 'Image payload too large.' });
        return;
      }
      imageDataBase64 = stripped;
      imageMimeType = rawMimeType.startsWith('image/') ? rawMimeType : 'image/jpeg';
    } else if (imageUrl) {
      const fetched = await fetchImageAsBase64(imageUrl);
      imageDataBase64 = fetched.data;
      imageMimeType = fetched.mimeType;
    } else {
      res.status(400).json({ error: 'An uploaded product imageUrl or imageBase64 is required.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const promptText = [
      'Identify the single best e-commerce product category for this product photo.',
      filename ? `Original filename hint (secondary only): ${filename}` : '',
      CATEGORY_CLASSIFICATION_GUIDE,
      `Allowed categories (you MUST return one of these exact strings): ${ALLOWED_PRODUCT_CATEGORIES.join(' | ')}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    let responseText = '';
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const result = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: imageMimeType,
                  data: imageDataBase64,
                },
              },
              {
                text: promptText,
              },
            ],
          },
          config: {
            systemInstruction:
              'You are an accurate fashion and beauty product catalog classifier. Always pick the exact matching category name from the allowed list and return valid JSON.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  description: 'Exact category name from the allowed category list.',
                },
                confidence: {
                  type: Type.STRING,
                  description: 'Confidence level: high, medium, or low.',
                },
              },
            },
          },
        });
        responseText = String(result.text || '').trim();
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (attempt < 2 && isRetryableGeminiError(err)) {
          await sleep(350 * (attempt + 1));
          continue;
        }
        break;
      }
    }

    if (lastError) {
      const msg =
        lastError instanceof Error ? lastError.message : 'Gemini category detection failed.';
      res.status(502).json({ error: msg });
      return;
    }

    let parsed: { category?: string; confidence?: string } = {};
    try {
      parsed = JSON.parse(responseText || '{}') as {
        category?: string;
        confidence?: string;
      };
    } catch {
      parsed = { category: responseText };
    }

    const matchedCategory = normalizeDetectedCategory(parsed.category);
    if (!matchedCategory) {
      res.status(422).json({
        error: 'Could not confidently match this image to a preset category.',
      });
      return;
    }

    res.status(200).json({
      category: matchedCategory,
      confidence: String(parsed.confidence || 'medium').toLowerCase(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to detect category from image.';
    res.status(500).json({ error: message });
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await handleDetectCategory(
    {
      method: req.method,
      headers: req.headers as Record<string, string | string[] | undefined>,
      query: req.query as Record<string, string | string[] | undefined>,
      body: req.body,
    },
    res
  );
}
