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

const SUBCATEGORY_MAP: Record<string, readonly string[]> = {
  "Women's Clothing": ['Lehenga', 'Gown', 'Salwar Kameez', 'Jeans', 'Trousers', 'Skirt', 'Co-ord Sets', 'Dress'],
  Saree: ['Silk Saree', 'Cotton Saree', 'Georgette Saree', 'Chiffon Saree', 'Banarasi Saree', 'Tant Saree', 'Organza Saree', 'Party Wear Saree'],
  Kurti: ['Straight Kurti', 'Anarkali Kurti', 'Alia Cut Kurti', 'Naira Cut Kurti', 'Short Kurti', 'Kurti Pant Dupatta Set'],
  Top: ['Crop Top', 'T-Shirt', 'Shirt', 'Tunic', 'Off-Shoulder Top', 'Party Top'],
  'Bottom Wear': ['Leggings', 'Jeggings', 'Palazzo', 'Sharara', 'Pants', 'Denim Shorts'],
  'Winter Collection': ['Hoodie', 'Sweater', 'Cardigan', 'Jacket', 'Shawl', 'Woolen Kurti', 'Muffler'],
  'Nightwear & Loungewear': ['Night Suit', 'Cotton Nighty', 'Shorts Set', 'Kaftan', 'Slip Dress'],
  'Activewear & Sportswear': ['Gym Leggings', 'Sports Bra', 'Track Pants', 'Gym T-Shirt', 'Yoga Mat'],
  'Maternity & Nursing': ['Maternity Kurti', 'Feeding Dress', 'Nursing Bra', 'Stretch Mark Cream'],
  'Bridal & Ethnic Wear': ['Bridal Lehenga', 'Banarasi Set', 'Bridal Jewellery', 'Chooda', 'Kaleere', 'Heavy Dupatta'],
  "Women's Innerwear": ['Bra', 'Panty', 'Camisole', 'Shapewear', 'Thermal Innerwear'],
  Shoes: ['Heels', 'Flat Sandals', 'Sneakers', 'Loafers', 'Boots', 'Ethnic Jutti', 'Kolhapuri'],
  "Women's Jewellery": ['Necklace', 'Earrings (Jhumka, Stud)', 'Bangles', 'Bracelet', 'Ring', 'Anklet', 'Jewellery Set'],
  Cosmetics: ['Foundation', 'Lipstick', 'Kajal', 'Eyeliner', 'Mascara', 'Blush', 'Compact Powder', 'Nail Polish'],
  'Cosmetics & Beauty Products': ['Foundation', 'Lipstick', 'Kajal', 'Eyeliner', 'Mascara', 'Blush', 'Compact Powder', 'Nail Polish'],
  Skincare: ['Face Wash', 'Moisturizer', 'Sunscreen', 'Face Serum', 'Sheet Mask', 'Lip Balm', 'Body Lotion', 'Scrub'],
  'Hair Care & Styling': ['Shampoo', 'Conditioner', 'Hair Oil', 'Hair Serum', 'Hair Dryer', 'Straightener', 'Curler'],
  'Personal Care & Hygiene': ['Sanitary Pad', 'Menstrual Cup', 'Panty Liner', 'Intimate Wash', 'Razor', 'Hair Removal Cream'],
  'Perfumes & Fragrances': ['Perfume (EDP/EDT)', 'Body Mist', 'Deodorant', 'Roll-On', 'Attar'],
  'Fashion Accessories': ['Sunglasses', 'Watch', 'Belt', 'Hair Clip', 'Scrunchie', 'Dupatta / Scarf'],
  'Bags & Wallets': ['Handbag', 'Sling Bag', 'Tote Bag', 'Backpack', 'Clutch Bag', 'Wallet', 'Cosmetic Pouch', 'Card Holder'],
};

const CATEGORY_CLASSIFICATION_GUIDE = `
Choose the SINGLE best matching category from the exact allowed list below based on the product photo (and optional filename), and also pick the closest English subCategory if applicable:
- "Saree": Silk Saree, Cotton Saree, Georgette Saree, Chiffon Saree, Banarasi Saree, Tant Saree, Organza Saree, Party Wear Saree.
- "Kurti": Straight Kurti, Anarkali Kurti, Alia Cut Kurti, Naira Cut Kurti, Short Kurti, Kurti Pant Dupatta Set.
- "Top": Crop Top, T-Shirt, Shirt, Tunic, Off-Shoulder Top, Party Top.
- "Bottom Wear": Leggings, Jeggings, Palazzo, Sharara, Pants, Denim Shorts.
- "Women's Clothing": Lehenga, Gown, Salwar Kameez, Jeans, Trousers, Skirt, Co-ord Sets, Dress.
- "Bridal & Ethnic Wear": Bridal Lehenga, Banarasi Set, Bridal Jewellery, Chooda, Kaleere, Heavy Dupatta.
- "Winter Collection": Hoodie, Sweater, Cardigan, Jacket, Shawl, Woolen Kurti, Muffler.
- "Nightwear & Loungewear": Night Suit, Cotton Nighty, Shorts Set, Kaftan, Slip Dress.
- "Activewear & Sportswear": Gym Leggings, Sports Bra, Track Pants, Gym T-Shirt, Yoga Mat.
- "Maternity & Nursing": Maternity Kurti, Feeding Dress, Nursing Bra, Stretch Mark Cream.
- "Women's Innerwear": Bra, Panty, Camisole, Shapewear, Thermal Innerwear.
- "Women's Jewellery": Necklace, Earrings (Jhumka, Stud), Bangles, Bracelet, Ring, Anklet, Jewellery Set.
- "Bags & Wallets": Handbag, Sling Bag, Tote Bag, Backpack, Clutch Bag, Wallet, Cosmetic Pouch, Card Holder.
- "Shoes": Heels, Flat Sandals, Sneakers, Loafers, Boots, Ethnic Jutti, Kolhapuri.
- "Fashion Accessories": Sunglasses, Watch, Belt, Hair Clip, Scrunchie, Dupatta / Scarf.
- "Cosmetics": Foundation, Lipstick, Kajal, Eyeliner, Mascara, Blush, Compact Powder, Nail Polish.
- "Cosmetics & Beauty Products": Foundation, Lipstick, Kajal, Eyeliner, Mascara, Blush, Compact Powder, Nail Polish.
- "Skincare": Face Wash, Moisturizer, Sunscreen, Face Serum, Sheet Mask, Lip Balm, Body Lotion, Scrub.
- "Hair Care & Styling": Shampoo, Conditioner, Hair Oil, Hair Serum, Hair Dryer, Straightener, Curler.
- "Perfumes & Fragrances": Perfume (EDP/EDT), Body Mist, Deodorant, Roll-On, Attar.
- "Personal Care & Hygiene": Sanitary Pad, Menstrual Cup, Panty Liner, Intimate Wash, Razor, Hair Removal Cream.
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

function normalizeDetectedSubCategory(
  category: string,
  rawSubCategory?: string | null
): string {
  const cleaned = String(rawSubCategory || '').trim().toLowerCase();
  if (!cleaned) return '';
  const options = SUBCATEGORY_MAP[category] || [];
  for (const sub of options) {
    if (sub.toLowerCase() === cleaned) return sub;
  }
  for (const sub of options) {
    if (cleaned.includes(sub.toLowerCase()) || sub.toLowerCase().includes(cleaned)) {
      return sub;
    }
  }
  return '';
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
                subCategory: {
                  type: Type.STRING,
                  description: 'Matching English sub-category name for that category, or empty string if unsure.',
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

    let parsed: { category?: string; subCategory?: string; confidence?: string } = {};
    try {
      parsed = JSON.parse(responseText || '{}') as {
        category?: string;
        subCategory?: string;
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
    const matchedSubCategory = normalizeDetectedSubCategory(
      matchedCategory,
      parsed.subCategory
    );

    res.status(200).json({
      category: matchedCategory,
      ...(matchedSubCategory ? { subCategory: matchedSubCategory } : {}),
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
