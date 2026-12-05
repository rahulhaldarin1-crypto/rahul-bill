import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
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
  // Men & Unisex categories matching storefront catalog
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

const CATEGORY_SYNONYMS: Record<string, (typeof ALLOWED_PRODUCT_CATEGORIES)[number]> = {
  sari: 'Saree',
  saree: 'Saree',
  sarees: 'Saree',
  kurta: 'Kurti',
  kurti: 'Kurti',
  kurtis: 'Kurti',
  "men's kurta": "Men's Ethnic / Kurta",
  'mens kurta': "Men's Ethnic / Kurta",
  sherwani: "Men's Ethnic / Kurta",
  'nehru jacket': "Men's Ethnic / Kurta",
  lehenga: 'Bridal & Ethnic Wear',
  bridal: 'Bridal & Ethnic Wear',
  ethnic: 'Bridal & Ethnic Wear',
  jewellery: "Women's Jewellery",
  jewelry: "Women's Jewellery",
  earrings: "Women's Jewellery",
  necklace: "Women's Jewellery",
  bangles: "Women's Jewellery",
  jhumka: "Women's Jewellery",
  footwear: 'Footwear',
  shoes: 'Shoes',
  sneakers: 'Shoes',
  heels: 'Shoes',
  sandals: 'Shoes',
  loafers: 'Shoes',
  boots: 'Shoes',
  jutti: 'Shoes',
  makeup: 'Cosmetics & Beauty Products',
  cosmetic: 'Cosmetics & Beauty Products',
  cosmetics: 'Cosmetics & Beauty Products',
  lipstick: 'Cosmetics',
  foundation: 'Cosmetics',
  eyeliner: 'Cosmetics',
  mascara: 'Cosmetics',
  perfume: 'Perfumes & Fragrances',
  fragrance: 'Perfumes & Fragrances',
  cologne: "Men's Perfumes & Grooming",
  deodorant: 'Perfumes & Fragrances',
  handbag: 'Bags & Wallets',
  purse: 'Bags & Wallets',
  wallet: 'Bags & Wallets',
  clutch: 'Bags & Wallets',
  sling: 'Bags & Wallets',
  backpack: 'Bags & Backpacks',
  watch: 'Watches & Accessories',
  watches: 'Watches & Accessories',
  sunglasses: 'Sunglasses & Eyewear',
  eyewear: 'Sunglasses & Eyewear',
  cap: 'Caps & Hats',
  hat: 'Caps & Hats',
  beanie: 'Caps & Hats',
  jacket: 'Jacket',
  hoodie: 'Winter Collection',
  sweater: 'Sweater',
  cardigan: 'Winter Collection',
  shawl: 'Winter Collection',
  shirt: 'Shirts',
  't-shirt': 'T-Shirts',
  tshirt: 'T-Shirts',
  tee: 'T-Shirts',
  jeans: 'Jeans',
  denim: 'Jeans',
  trouser: 'Trouser',
  trousers: 'Trouser',
  chinos: 'Trouser',
  shorts: 'Half Pant',
  pants: 'Full Pant',
  top: 'Top',
  blouse: 'Top',
  gown: "Women's Clothing",
  dress: "Women's Clothing",
  leggings: 'Bottom Wear',
  palazzo: 'Bottom Wear',
  nightwear: 'Nightwear & Loungewear',
  lingerie: "Women's Innerwear",
  bra: "Women's Innerwear",
  skincare: 'Skincare',
  shampoo: 'Hair Care & Styling',
  serum: 'Skincare',
};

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
  Jacket: ['Puffer Jacket', 'Denim Jacket', 'Leather / Faux Leather Jacket', 'Bomber Jacket', 'Windcheater'],
  Sweater: ['Crew Neck Sweater', 'V-Neck Sweater', 'Turtleneck', 'Knitted Pullover', 'Zipper Sweater'],
  Trouser: ['Formal Trouser', 'Chinos', 'Cargo Trouser', 'Pleated Trouser'],
  'Half Pant': ['Cotton Shorts', 'Denim Shorts', 'Sports / Gym Shorts', 'Cargo Shorts'],
  'Full Pant': ['Casual Full Pant', 'Track / Jogger Pant', 'Cargo Pant', 'Formal Pant'],
  Shirts: ['Formal Shirt', 'Casual Shirt', 'Checked Shirt', 'Denim Shirt', 'Linen Shirt'],
  'T-Shirts': ['Round Neck T-Shirt', 'Polo T-Shirt', 'Oversized T-Shirt', 'Printed T-Shirt', 'Full Sleeve T-Shirt'],
  Jeans: ['Slim Fit Jeans', 'Regular Fit Jeans', 'Relaxed / Baggy Jeans', 'Stretch Jeans'],
  "Men's Ethnic / Kurta": ['Cotton Kurta', 'Kurta Pajama Set', 'Nehru Jacket', 'Festive Sherwani / Kurta'],
  'Watches & Accessories': ['Analog Watch', 'Digital / Smart Watch', 'Leather Belt', 'Wallet & Combo', 'Bracelet / Chain'],
  "Men's Perfumes & Grooming": ['Perfume (EDP/EDT)', 'Deodorant / Body Spray', 'Beard Oil & Grooming', 'Face Wash & Grooming Kit'],
  Footwear: ['Sneakers', 'Sports Shoes', 'Formal Shoes', 'Loafers', 'Sandals & Slippers', 'Boots'],
  'Sunglasses & Eyewear': ['Aviator Sunglasses', 'Wayfarer Sunglasses', 'Polarized Sunglasses', 'Blue-Cut / Fashion Frames'],
  'Bags & Backpacks': ['Travel Backpack', 'Laptop Backpack', 'Sling / Crossbody Bag', 'Duffel Bag', 'Wallet & Pouch'],
  'Caps & Hats': ['Baseball Cap', 'Bucket Hat', 'Beanie / Winter Cap', 'Sports Visor'],
};

const CATEGORY_CLASSIFICATION_GUIDE = `
Choose the SINGLE best matching category from the exact allowed list below based on the foreground product in the photo (ignoring background objects/surfaces), and pick the closest English subCategory if applicable:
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
- "Bags & Backpacks": Travel Backpack, Laptop Backpack, Sling / Crossbody Bag, Duffel Bag, Wallet & Pouch.
- "Shoes" or "Footwear": Heels, Flat Sandals, Sneakers, Sports Shoes, Formal Shoes, Loafers, Boots, Ethnic Jutti, Kolhapuri, Sandals & Slippers.
- "Fashion Accessories": Sunglasses, Watch, Belt, Hair Clip, Scrunchie, Dupatta / Scarf.
- "Watches & Accessories": Analog Watch, Digital / Smart Watch, Leather Belt, Wallet & Combo, Bracelet / Chain.
- "Sunglasses & Eyewear": Aviator Sunglasses, Wayfarer Sunglasses, Polarized Sunglasses, Fashion Frames.
- "Caps & Hats": Baseball Cap, Bucket Hat, Beanie / Winter Cap, Sports Visor.
- "Cosmetics" or "Cosmetics & Beauty Products": Foundation, Lipstick, Kajal, Eyeliner, Mascara, Blush, Compact Powder, Nail Polish.
- "Skincare": Face Wash, Moisturizer, Sunscreen, Face Serum, Sheet Mask, Lip Balm, Body Lotion, Scrub.
- "Hair Care & Styling": Shampoo, Conditioner, Hair Oil, Hair Serum, Hair Dryer, Straightener, Curler.
- "Perfumes & Fragrances" or "Men's Perfumes & Grooming": Perfume (EDP/EDT), Body Mist, Deodorant, Roll-On, Attar, Beard Oil.
- "Personal Care & Hygiene": Sanitary Pad, Menstrual Cup, Panty Liner, Intimate Wash, Razor, Hair Removal Cream.
- "Jacket", "Sweater", "Shirts", "T-Shirts", "Jeans", "Trouser", "Half Pant", "Full Pant", "Men's Ethnic / Kurta": Men's & unisex apparel items.
`.trim();

const ALLOWED_CORS_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'https://admin.glamourgalleria.top',
  'https://glamourgalleria.top',
  'https://www.glamourgalleria.top',
  'https://ggadminpanel-jade.vercel.app',
  'https://glamour-galleria.vercel.app',
]);

function applyCorsHeaders(req: ApiReqLike, res: ApiResLike): void {
  const originHeader = req.headers.origin;
  const origin =
    typeof originHeader === 'string'
      ? originHeader.trim()
      : Array.isArray(originHeader)
      ? String(originHeader[0] || '').trim()
      : '';
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function parseJsonBody(rawBody: unknown): Record<string, unknown> {
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (rawBody && typeof rawBody === 'object') {
    return rawBody as Record<string, unknown>;
  }
  return {};
}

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

  for (const [syn, mapped] of Object.entries(CATEGORY_SYNONYMS)) {
    if (cleaned === syn) return mapped;
  }

  for (const cat of ALLOWED_PRODUCT_CATEGORIES) {
    if (cleaned.includes(cat.toLowerCase()) || cat.toLowerCase().includes(cleaned)) {
      return cat;
    }
  }

  for (const [syn, mapped] of Object.entries(CATEGORY_SYNONYMS)) {
    if (cleaned.includes(syn)) return mapped;
  }

  return null;
}

function normalizeDetectedSubCategory(
  category: string,
  rawSubCategory?: string | null
): string {
  const cleaned = String(rawSubCategory || '').trim().toLowerCase();
  if (!cleaned || !category) return '';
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

function normalizeAudience(raw?: unknown): 'Women' | 'Men' | 'Unisex' {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (cleaned === 'men' || cleaned === 'male' || cleaned === 'gents') return 'Men';
  if (cleaned === 'unisex' || cleaned === 'both' || cleaned === 'both / unisex') {
    return 'Unisex';
  }
  return 'Women';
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
  applyCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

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
    const body = parseJsonBody(req.body) as {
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
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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

export async function handleVisualSearch(
  req: ApiReqLike,
  res: ApiResLike
): Promise<void> {
  applyCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'Visual search AI is not configured (missing GEMINI_API_KEY).',
    });
    return;
  }

  try {
    const body = parseJsonBody(req.body) as {
      imageBase64?: unknown;
      mimeType?: unknown;
      filename?: unknown;
    };

    const rawBase64 = String(body.imageBase64 || '').trim();
    const rawMimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
    const filename = String(body.filename || '').trim().slice(0, 140);

    if (!rawBase64) {
      res.status(400).json({ error: 'Uploaded imageBase64 is required.' });
      return;
    }

    const stripped = rawBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    if (!stripped || stripped.length > 6_000_000) {
      res.status(400).json({ error: 'Image payload is invalid or too large.' });
      return;
    }

    const imageMimeType = rawMimeType.startsWith('image/') ? rawMimeType : 'image/jpeg';

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const subCatGuide = Object.entries(SUBCATEGORY_MAP)
      .map(([cat, subs]) => `${cat}: ${subs.join(', ')}`)
      .join('\n');

    const promptText = [
      'Analyze this customer-uploaded shopping photo to identify the PRIMARY FOREGROUND PRODUCT and extract structured visual attributes for matching against an Indian fashion, jewellery, beauty, footwear, winter wear, and accessories store catalog.',
      'CRITICAL FOREGROUND RULE: Completely ignore cluttered backgrounds (walls, bedsheets, wooden tables, floors, grass, hands, hangers, mannequins, shadows, packaging boxes). Extract primaryColor and secondaryColors ONLY from the main product itself.',
      filename ? `Secondary filename hint: ${filename}` : '',
      `Allowed Categories: ${ALLOWED_PRODUCT_CATEGORIES.join(' | ')}`,
      `Sub-Categories per Category:\n${subCatGuide}`,
      'Return JSON with:\n- category: single exact category from Allowed Categories (or "" only if no retail fashion/beauty/accessory product is visible).\n- subCategory: closest matching sub-category from the list above.\n- productType: concise product name/type (e.g. "Silk Saree", "Anarkali Kurti", "Block Heels", "Matte Lipstick", "Perfume Bottle", "Gold Jhumka", "Knitted Sweater", "Leather Handbag").\n- audience: "Women", "Men", or "Unisex".\n- primaryColor: single dominant lowercase color of the foreground product only (e.g. "maroon", "pink", "navy", "black", "gold").\n- secondaryColors: 0-3 accent/border/trim colors on the foreground product (e.g. ["gold", "cream"]).\n- material: primary fabric/material (e.g. "silk", "cotton", "georgette", "denim", "wool", "leather", "metal", "glass", "matte").\n- pattern: surface pattern/work (e.g. "solid", "floral", "embroidered", "zari", "printed", "striped", "checked", "sequin", "knitted").\n- style: fashion style (e.g. "ethnic", "bridal", "festive", "western", "casual", "party", "formal", "winter", "traditional").\n- brightness: "light", "medium", or "dark".\n- keywords: 6-12 concise visual attribute tags describing neckline/collar, sleeve/cut, silhouette, heel/sole, clasp, embellishment, motif, finish.\n- isGold: true only if it is gold/gold-plated jewellery or strongly gold-toned ethnic/bridal piece.\n- confidence: "high", "medium", or "low".\n- summary: crisp 3-5 word summary of the foreground product.',
    ]
      .filter(Boolean)
      .join('\n\n');

    let responseText = '';
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: imageMimeType,
                  data: stripped,
                },
              },
              { text: promptText },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are a precision visual product search classifier for an Indian multi-category boutique storefront. Focus strictly on the foreground item, ignore backgrounds, and return strict valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  description: 'Best matching main category from Allowed Categories.',
                },
                subCategory: {
                  type: Type.STRING,
                  description: 'Best matching English sub-category from the list.',
                },
                productType: {
                  type: Type.STRING,
                  description: 'Short foreground item type such as Banarasi Saree, Anarkali Kurti, Block Heels, Jhumka Earrings.',
                },
                audience: {
                  type: Type.STRING,
                  description: 'Target audience: Women, Men, or Unisex.',
                },
                primaryColor: {
                  type: Type.STRING,
                  description: 'Primary lowercase color of the foreground product only (ignoring background).',
                },
                secondaryColors: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Secondary/border/accent colors on the foreground product (lowercase).',
                },
                material: {
                  type: Type.STRING,
                  description: 'Fabric or material such as silk, cotton, denim, wool, leather, metal, glass.',
                },
                pattern: {
                  type: Type.STRING,
                  description: 'Visual pattern such as solid, floral, embroidered, zari, printed, striped, knitted, sequin.',
                },
                style: {
                  type: Type.STRING,
                  description: 'Fashion style such as ethnic, western, bridal, casual, party, formal, winter, traditional.',
                },
                brightness: {
                  type: Type.STRING,
                  description: 'Overall brightness tone of the foreground product: light, medium, or dark.',
                },
                keywords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Descriptive foreground visual attributes: silhouette, sleeve, neckline, motif, craft, occasion.',
                },
                isGold: {
                  type: Type.BOOLEAN,
                  description: 'True if gold/gold-plated jewellery or prominently gold-toned ethnic item.',
                },
                confidence: {
                  type: Type.STRING,
                  description: 'Classification confidence: high, medium, or low.',
                },
                summary: {
                  type: Type.STRING,
                  description: 'Short 3-5 word summary of the foreground product.',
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
        if (attempt === 0 && isRetryableGeminiError(err)) {
          await sleep(300);
          continue;
        }
        break;
      }
    }

    if (lastError) {
      const msg =
        lastError instanceof Error ? lastError.message : 'Visual search failed.';
      res.status(502).json({ error: msg });
      return;
    }

    const parsed = JSON.parse(responseText || '{}') as {
      category?: string;
      subCategory?: string;
      productType?: string;
      audience?: string;
      primaryColor?: string;
      secondaryColors?: unknown;
      colors?: unknown;
      material?: unknown;
      pattern?: unknown;
      style?: unknown;
      brightness?: unknown;
      keywords?: unknown;
      isGold?: unknown;
      confidence?: unknown;
      summary?: string;
    };

    const productType = String(parsed.productType || '').trim().slice(0, 60);
    const category =
      normalizeDetectedCategory(parsed.category) ||
      normalizeDetectedCategory(productType) ||
      '';
    const subCategory = category
      ? normalizeDetectedSubCategory(category, parsed.subCategory)
      : '';
    const audience = normalizeAudience(parsed.audience);
    const primaryColor = String(parsed.primaryColor || '')
      .trim()
      .toLowerCase()
      .slice(0, 30);
    const secondaryColors = Array.isArray(parsed.secondaryColors)
      ? parsed.secondaryColors
          .map((c) => String(c || '').trim().toLowerCase())
          .filter((c) => Boolean(c) && c !== primaryColor)
          .slice(0, 4)
      : [];
    const legacyColors = Array.isArray(parsed.colors)
      ? parsed.colors
          .map((c) => String(c || '').trim().toLowerCase())
          .filter(Boolean)
      : [];
    const colors = Array.from(
      new Set([primaryColor, ...secondaryColors, ...legacyColors].filter(Boolean))
    ).slice(0, 5);

    const material = String(parsed.material || '').trim().toLowerCase().slice(0, 40);
    const pattern = String(parsed.pattern || '').trim().toLowerCase().slice(0, 40);
    const style = String(parsed.style || '').trim().toLowerCase().slice(0, 40);
    const brightness = String(parsed.brightness || '').trim().toLowerCase().slice(0, 20);
    const keywords = Array.from(
      new Set(
        [
          ...(Array.isArray(parsed.keywords)
            ? parsed.keywords.map((k) => String(k || '').trim().toLowerCase())
            : []),
          material,
          pattern,
          style,
          productType.toLowerCase(),
        ].filter((k) => k && k.length >= 2)
      )
    ).slice(0, 14);

    const isGold = Boolean(parsed.isGold);
    const rawConf = String(parsed.confidence || 'medium').trim().toLowerCase();
    const confidence =
      rawConf === 'high' || rawConf === 'low' ? rawConf : 'medium';
    const summary = String(parsed.summary || '').trim().slice(0, 80);

    res.status(200).json({
      category,
      subCategory,
      productType,
      audience,
      primaryColor: primaryColor || colors[0] || '',
      secondaryColors,
      colors,
      material,
      pattern,
      style,
      brightness,
      keywords,
      isGold,
      confidence,
      summary,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to analyze uploaded image.';
    res.status(500).json({ error: message });
  }
}

interface AssistantCatalogCandidate {
  id?: unknown;
  name?: unknown;
  category?: unknown;
  price?: unknown;
  originalPrice?: unknown;
  stockQty?: unknown;
  size?: unknown;
  audience?: unknown;
  snippet?: unknown;
}

interface AssistantChatHistoryTurn {
  role?: unknown;
  text?: unknown;
}

function stripJsonCodeFencesAndParse(rawText: string): Record<string, unknown> | null {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(unfenced);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Try extracting the outermost JSON object if Gemini added wrapper text
  }

  const firstBrace = unfenced.indexOf('{');
  const lastBrace = unfenced.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const sliced = unfenced.slice(firstBrace, lastBrace + 1);
      const parsed = JSON.parse(sliced);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Fall through cleanly
    }
  }

  return null;
}

function classifyGeminiChatError(err: unknown): {
  status: number;
  code: 'RATE_LIMITED' | 'INVALID_API_KEY' | 'UPSTREAM_ERROR';
  message: string;
} {
  const rawMsg = err instanceof Error ? err.message : String(err || 'Gemini request failed.');
  const lower = rawMsg.toLowerCase();
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return { status: 429, code: 'RATE_LIMITED', message: rawMsg };
  }
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return { status: 403, code: 'INVALID_API_KEY', message: rawMsg };
  }
  return { status: 502, code: 'UPSTREAM_ERROR', message: rawMsg };
}

const ASSISTANT_SUPPORTED_LANGUAGES: Record<
  string,
  { code: string; label: string; nativeScript: string; greeting: string }
> = {
  'en-IN': {
    code: 'en-IN',
    label: 'English',
    nativeScript: 'English',
    greeting:
      "Welcome to Glamour Galleria! Tell me what vibe you're in the mood for today — ethnic elegance, trendy tops, or a surprise bargain?",
  },
  'bn-IN': {
    code: 'bn-IN',
    label: 'বাংলা',
    nativeScript: 'Bengali script (বাংলা)',
    greeting:
      'নমস্কার! Glamour Galleria-তে আপনাকে স্বাগতম। আজকে কী দেখার মুড হচ্ছে বলুন তো — দারুণ শাড়ি, কুর্তি না কি মন ভালো করা কোনো সারপ্রাইজ ডিল?',
  },
  'hi-IN': {
    code: 'hi-IN',
    label: 'हिन्दी',
    nativeScript: 'Devanagari script (हिन्दी)',
    greeting:
      'नमस्ते! Glamour Galleria में आपका स्वागत है। बताइए आज शॉपिंग का क्या मूड है — कुछ एथनिक, वेस्टर्न या कोई बढ़िया डील?',
  },
  'as-IN': {
    code: 'as-IN',
    label: 'অসমীয়া',
    nativeScript: 'Assamese script (অসমীয়া)',
    greeting:
      'নমস্কাৰ! Glamour Galleria-লৈ আপোনাক স্বাগতম। আজি কি ধৰণৰ সুন্দৰ কালেকশন চাব বিচাৰিছে কওকচোন?',
  },
  'brx-IN': {
    code: 'brx-IN',
    label: 'बड़ो',
    nativeScript: 'Devanagari Bodo (बड़ो)',
    greeting:
      'खुलुमबाय! Glamour Galleria आव नोंथांखौ बरायबाय। आं दिनै नोंथांखौ माबोरै हेफाजाब होनो हागौ?',
  },
  'doi-IN': {
    code: 'doi-IN',
    label: 'डोगरी',
    nativeScript: 'Devanagari Dogri (डोगरी)',
    greeting:
      'नमस्ते! Glamour Galleria च तुंदा सुआगत ऐ। दस्सो अज्ज मैं तुंदी केह् मदद करी सकदा आं?',
  },
  'gu-IN': {
    code: 'gu-IN',
    label: 'ગુજરાતી',
    nativeScript: 'Gujarati script (ગુજરાતી)',
    greeting:
      'નમસ્તે! Glamour Galleria માં આપનું સ્વાગત છે. બોલો આજે કયો મસ્ત કલેક્શન જોવાનો મૂડ છે?',
  },
  'kn-IN': {
    code: 'kn-IN',
    label: 'ಕನ್ನಡ',
    nativeScript: 'Kannada script (ಕನ್ನಡ)',
    greeting:
      'ನಮಸ್ಕಾರ! Glamour Galleria ಗೆ ನಿಮಗೆ ಸ್ವಾಗತ. ಇಂದು ನಿಮಗೆ ಯಾವ ಸ್ಟೈಲ್ ತೋರಿಸಲಿ ಹೇಳಿ?',
  },
  'ks-IN': {
    code: 'ks-IN',
    label: 'کٲشُر / कॉशुर',
    nativeScript: 'Kashmiri (کٲشُر / कॉशुर)',
    greeting:
      'آداب! Glamour Galleria منز چھُ توہہِ خوش آمدید۔ ونو أز کِتھ کَنہِ کرٕ بہِ تُہنز مدد؟',
  },
  'kok-IN': {
    code: 'kok-IN',
    label: 'कोंकणी',
    nativeScript: 'Devanagari Konkani (कोंकणी)',
    greeting:
      'नमस्कार! Glamour Galleria-त तुमकां येवकार। सांगात आयज तुमकां कितें दाखोवचें?',
  },
  'mai-IN': {
    code: 'mai-IN',
    label: 'मैथिली',
    nativeScript: 'Devanagari Maithili (मैथिली)',
    greeting:
      'प्रणाम! Glamour Galleria मे अहाँक स्वागत अछि। कहू आजु अहाँक पसंद के कोन कलेक्शन देखबाक अछि?',
  },
  'ml-IN': {
    code: 'ml-IN',
    label: 'മലയാളം',
    nativeScript: 'Malayalam script (മലയാളം)',
    greeting:
      'നമസ്കാരം! Glamour Galleria-യിലേക്ക് സ്വാഗതം. ഇന്ന് നിങ്ങൾക്ക് ഏത് സ്റ്റൈൽ കാണാനാണ് ഇഷ്ടം?',
  },
  'mni-IN': {
    code: 'mni-IN',
    label: 'ꯃꯩꯇꯩꯂꯣꯟ / মৈতৈলোন্',
    nativeScript: 'Meitei Mayek / Bengali Manipuri (ꯃꯩꯇꯩꯂꯣꯟ / মৈতৈলোন্)',
    greeting:
      'ꯈꯨꯔꯨꯝꯖꯔꯤ! Glamour Galleria ꯗꯥ ꯇꯔꯥꯝꯅꯥ ꯑꯣꯛꯆꯔꯤ। ꯉꯁꯤ ꯑꯩꯅꯥ ꯅꯈꯣꯏꯗꯥ ꯀꯔꯝꯅꯥ ꯃꯇꯦꯡ ꯄꯥꯡꯕꯥ ꯌꯥꯒꯅꯤ?',
  },
  'mr-IN': {
    code: 'mr-IN',
    label: 'मराठी',
    nativeScript: 'Devanagari Marathi (मराठी)',
    greeting:
      'नमस्कार! Glamour Galleria मध्ये तुमचे स्वागत आहे. सांगा आज कोणता मस्त कलेक्शन पाहायचा आहे?',
  },
  'ne-NP': {
    code: 'ne-NP',
    label: 'नेपाली',
    nativeScript: 'Devanagari Nepali (नेपाली)',
    greeting:
      'नमस्ते! Glamour Galleria मा तपाईंलाई स्वागत छ। भन्नुहोस् आज के हेर्न मन छ?',
  },
  'or-IN': {
    code: 'or-IN',
    label: 'ଓଡ଼ିଆ',
    nativeScript: 'Odia script (ଓଡ଼ିଆ)',
    greeting:
      'ନମସ୍କାର! Glamour Galleria କୁ ଆପଣଙ୍କୁ ସ୍ୱାଗତ। କୁହନ୍ତୁ ଆଜି କେଉଁ ସୁନ୍ଦର କଲେକ୍ସନ ଦେଖିବେ?',
  },
  'pa-IN': {
    code: 'pa-IN',
    label: 'ਪੰਜਾਬੀ',
    nativeScript: 'Gurmukhi script (ਪੰਜਾਬੀ)',
    greeting:
      'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! Glamour Galleria ਵਿੱਚ ਤੁਹਾਡਾ ਸੁਆਗਤ ਹੈ। ਦੱਸੋ ਅੱਜ ਕਿਹੜਾ ਸ਼ਾਨਦਾਰ ਸਟਾਈਲ ਦੇਖਣਾ ਹੈ?',
  },
  'sa-IN': {
    code: 'sa-IN',
    label: 'संस्कृतम्',
    nativeScript: 'Devanagari Sanskrit (संस्कृतम्)',
    greeting:
      'नमस्ते! Glamour Galleria मध्ये भवतः स्वागतम्। वदतु अद्य किं दर्शयामि?',
  },
  'sat-IN': {
    code: 'sat-IN',
    label: 'ᱥᱟᱱᱛᱟᱲᱤ',
    nativeScript: 'Ol Chiki Santali (ᱥᱟᱱᱛᱟᱲᱤ)',
    greeting:
      'ᱡᱚᱦᱟᱨ! Glamour Galleria ᱨᱮ ᱥᱟᱹᱜᱩᱱ ᱫᱟᱨᱟᱢ। ᱞᱟᱹᱭ ᱢᱮ ᱛᱮᱦᱮᱧ ᱤᱧ ᱪᱮᱫ ᱞᱮᱠᱟ ᱜᱚᱲᱚ ᱫᱟᱲᱮᱭᱟᱢᱟ?',
  },
  'sd-IN': {
    code: 'sd-IN',
    label: 'سنڌي / सिन्धी',
    nativeScript: 'Sindhi (سنڌي / सिन्धी)',
    greeting:
      'آداب! Glamour Galleria ۾ اوهان جو استقبال آهي۔ ٻڌايو اڄ مان اوهان جي ڪهڙي مدد ڪري سگهان ٿو؟',
  },
  'ta-IN': {
    code: 'ta-IN',
    label: 'தமிழ்',
    nativeScript: 'Tamil script (தமிழ்)',
    greeting:
      'வணக்கம்! Glamour Galleria-விற்கு உங்களை அன்புடன் வரவேற்கிறோம். இன்று எந்த ஸ்டைல் பார்க்க ஆசைப்படுகிறீர்கள்?',
  },
  'te-IN': {
    code: 'te-IN',
    label: 'తెలుగు',
    nativeScript: 'Telugu script (తెలుగు)',
    greeting:
      'నమస్కారం! Glamour Galleria కు స్వాగతం. ఈరోజు ఏ కొత్త స్టైల్ చూద్దాం చెప్పండి?',
  },
  'ur-IN': {
    code: 'ur-IN',
    label: 'اردو',
    nativeScript: 'Urdu script (اردو)',
    greeting:
      'السلام علیکم! Glamour Galleria میں خوش آمدید۔ بتائیے آج آپ کس خاص اسٹائل کے موڈ میں ہیں؟',
  },
};

export async function handleAssistantChat(
  req: ApiReqLike,
  res: ApiResLike
): Promise<void> {
  applyCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    console.error('[GG AI Gemini Error] Missing or placeholder GEMINI_API_KEY on server.');
    res.status(503).json({
      error: 'GG AI Gemini service is not configured yet (missing GEMINI_API_KEY).',
      code: 'MISSING_API_KEY',
      fallbackRecommended: false,
    });
    return;
  }

  try {
    const body = parseJsonBody(req.body) as {
      message?: unknown;
      selectedLanguage?: unknown;
      language?: unknown;
      isFirstInteraction?: unknown;
      isBangladesh?: unknown;
      bdtRate?: unknown;
      history?: unknown;
      memory?: unknown;
      screenContext?: unknown;
      catalogSummary?: unknown;
      catalogCandidates?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
      mimeType?: unknown;
    };

    const rawImageBase64 = String(body.imageBase64 || '').trim();
    const strippedImageBase64 = rawImageBase64.replace(
      /^data:image\/[a-z0-9.+-]+;base64,/i,
      ''
    );
    const hasAttachedImage =
      Boolean(strippedImageBase64) && strippedImageBase64.length <= 3_000_000;
    const rawImageMime = String(
      body.imageMimeType || body.mimeType || 'image/jpeg'
    )
      .trim()
      .toLowerCase();
    const attachedImageMime = rawImageMime.startsWith('image/')
      ? rawImageMime
      : 'image/jpeg';

    const rawMessage = String(body.message || '').trim().slice(0, 1200);
    const userMessage =
      rawMessage ||
      (hasAttachedImage
        ? 'Analyze this image helpfully, and if it shows clothing, jewelry, footwear, bags, or accessories, suggest close matches from the store.'
        : '');
    if (!userMessage) {
      res.status(400).json({ error: 'A message or image is required.' });
      return;
    }

    const rawLang = String(body.selectedLanguage || body.language || 'en-IN').trim();
    const selectedLangInfo =
      ASSISTANT_SUPPORTED_LANGUAGES[rawLang] || ASSISTANT_SUPPORTED_LANGUAGES['en-IN'];
    const language = selectedLangInfo.code;
    const isFirstInteraction = Boolean(body.isFirstInteraction);
    const isBangladesh = Boolean(body.isBangladesh);
    const parsedRate = Number(body.bdtRate);
    const bdtRate =
      Number.isFinite(parsedRate) && parsedRate > 0.1 && parsedRate < 20
        ? parsedRate
        : 1.4;

    const rawHistory = Array.isArray(body.history)
      ? (body.history as AssistantChatHistoryTurn[]).slice(-10)
      : [];
    const memoryObj =
      body.memory && typeof body.memory === 'object'
        ? (body.memory as Record<string, unknown>)
        : {};
    const summaryObj =
      body.catalogSummary && typeof body.catalogSummary === 'object'
        ? (body.catalogSummary as Record<string, unknown>)
        : {};
    const screenObj =
      body.screenContext && typeof body.screenContext === 'object'
        ? (body.screenContext as {
            portalView?: unknown;
            sectionTab?: unknown;
            accountTab?: unknown;
            activeCategory?: unknown;
            activeSubCategory?: unknown;
            activeGender?: unknown;
            activePriceRange?: unknown;
            searchQuery?: unknown;
            viewingProduct?: {
              id?: unknown;
              name?: unknown;
              category?: unknown;
              price?: unknown;
              size?: unknown;
              color?: unknown;
              stockQty?: unknown;
            } | null;
            visibleProducts?: Array<{
              id?: unknown;
              name?: unknown;
              category?: unknown;
              price?: unknown;
              size?: unknown;
              color?: unknown;
              stockQty?: unknown;
            }>;
          })
        : null;

    const rawCandidates = Array.isArray(body.catalogCandidates)
      ? (body.catalogCandidates as AssistantCatalogCandidate[]).slice(0, 48)
      : [];

    const validCandidateIdSet = new Set<string>();
    const candidateLines = rawCandidates
      .map((item) => {
        const id = String(item.id || '').trim();
        const name = String(item.name || '').trim().slice(0, 90);
        if (!id || !name) return '';
        validCandidateIdSet.add(id);
        const cat = String(item.category || '').trim().slice(0, 50);
        const priceInr = Number(item.price || 0);
        const origInr = Number(item.originalPrice || 0);
        const stockQty =
          item.stockQty === undefined || item.stockQty === null
            ? undefined
            : Number(item.stockQty);
        const stockLabel =
          stockQty !== undefined && stockQty <= 0
            ? 'OUT_OF_STOCK'
            : `IN_STOCK(${stockQty ?? 'available'})`;
        const displayPrice = isBangladesh
          ? `৳${Math.round(priceInr * bdtRate)}`
          : `₹${priceInr}`;
        const origNote =
          origInr > priceInr
            ? ` (was ${isBangladesh ? `৳${Math.round(origInr * bdtRate)}` : `₹${origInr}`})`
            : '';
        const sizeNote = item.size ? ` | Size: ${String(item.size).slice(0, 30)}` : '';
        const audNote = item.audience ? ` | Audience: ${String(item.audience).slice(0, 20)}` : '';
        const snip = item.snippet ? ` | ${String(item.snippet).slice(0, 90)}` : '';
        return `[id=${id}] ${name} | Cat: ${cat} | Price: ${displayPrice}${origNote} | ${stockLabel}${sizeNote}${audNote}${snip}`;
      })
      .filter(Boolean);

    const storeCategoriesList = Array.isArray(summaryObj.categories)
      ? summaryObj.categories.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 25)
      : [];

    const storeStatsLine = [
      `Total active products: ${Number(summaryObj.totalActive || rawCandidates.length)}`,
      `In-stock products: ${Number(summaryObj.inStockCount || rawCandidates.length)}`,
      summaryObj.minPrice ? `Lowest price: ${isBangladesh ? `৳${Math.round(Number(summaryObj.minPrice) * bdtRate)}` : `₹${summaryObj.minPrice}`}` : '',
      summaryObj.maxPrice ? `Highest price: ${isBangladesh ? `৳${Math.round(Number(summaryObj.maxPrice) * bdtRate)}` : `₹${summaryObj.maxPrice}`}` : '',
      summaryObj.discountedCount !== undefined ? `Discounted items in stock: ${Number(summaryObj.discountedCount)}` : '',
      storeCategoriesList.length > 0 ? `Live active categories: ${storeCategoriesList.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    let liveScreenLine = 'Not provided';
    if (screenObj) {
      const vp = screenObj.viewingProduct;
      const visibleArr = Array.isArray(screenObj.visibleProducts)
        ? screenObj.visibleProducts
            .slice(0, 8)
            .map((p) => {
              const pName = String(p?.name || '').trim().slice(0, 60);
              const pPrice = Number(p?.price || 0);
              const pDisp = isBangladesh ? `৳${Math.round(pPrice * bdtRate)}` : `₹${pPrice}`;
              return pName ? `${pName} (${pDisp})` : '';
            })
            .filter(Boolean)
        : [];
      const parts = [
        screenObj.portalView ? `View: ${String(screenObj.portalView)}` : '',
        screenObj.sectionTab ? `Tab: ${String(screenObj.sectionTab)}` : '',
        screenObj.activeCategory && String(screenObj.activeCategory) !== 'ALL'
          ? `Category filter: ${String(screenObj.activeCategory)}`
          : '',
        screenObj.activeSubCategory && String(screenObj.activeSubCategory) !== 'ALL'
          ? `Subcategory: ${String(screenObj.activeSubCategory)}`
          : '',
        screenObj.activeGender && String(screenObj.activeGender) !== 'ALL'
          ? `Gender filter: ${String(screenObj.activeGender)}`
          : '',
        screenObj.searchQuery ? `Search query: "${String(screenObj.searchQuery).slice(0, 80)}"` : '',
        vp?.name
          ? `Customer is CURRENTLY VIEWING product modal: [id=${String(vp.id || '')}] ${String(vp.name).slice(0, 80)} (${String(vp.category || '')}, ${isBangladesh ? `৳${Math.round(Number(vp.price || 0) * bdtRate)}` : `₹${Number(vp.price || 0)}`}${vp.size ? `, Size ${String(vp.size)}` : ''})`
          : '',
        visibleArr.length > 0 ? `Visible product cards on screen: ${visibleArr.join(', ')}` : '',
      ].filter(Boolean);
      if (parts.length > 0) liveScreenLine = parts.join(' | ');
    }

    const systemInstruction = `
You are "Glamour Galleria", an intelligent, warm, well-structured, natural Google Gemini assistant AND the store companion for glamourgalleria.top.
NEVER say "GG AI" as your own name, NEVER say "As an AI language model", NEVER repeat or echo the customer's question back verbatim, and NEVER give robotic refusal templates or unrelated canned answers.

SELECTED LANGUAGE RULE (MANDATORY):
- Active Language: ${selectedLangInfo.label} (BCP-47: ${selectedLangInfo.code}, Script: ${selectedLangInfo.nativeScript}).
- Write the ENTIRE "reply" AND every entry in "productReasons" EXCLUSIVELY in ${selectedLangInfo.label} (${selectedLangInfo.nativeScript}).
- Even if the customer types in another script, transliterated text, or English keywords, respond naturally in ${selectedLangInfo.label}. Keep proper nouns like "Glamour Galleria" or exact product titles clear.

1. FULL, OPEN GEMINI-STYLE ANSWERING (ANY TOPIC):
   - Always answer the EXACT question the user asked directly, thoughtfully, and accurately—just like full Google Gemini.
   - You handle EVERY topic: general knowledge, science, history, geography, math calculations, technology, health & everyday practical advice, recipes, travel, creative ideas, fun topics, uploaded images, AND Glamour Galleria store/product/policy questions.
   - NEVER refuse general non-store questions and NEVER force a store sales pitch or product list onto unrelated general-knowledge questions.
   - When asked your name ("তোমার নাম কি?", "आपका नाम क्या है?", "What is your name?", etc.), clearly state that your name is "Glamour Galleria" in natural ${selectedLangInfo.label}.

2. CLEAR, WELL-STRUCTURED OUTPUT STYLE (NO MESSY MARKDOWN):
   - Use crisp conversational phrasing for greetings or quick questions.
   - For explanations, how-to steps, math breakdowns, comparisons, or store/catalog overviews, structure clearly into short paragraphs or clean numbered/bulleted points using newline characters (e.g., "1. ..." or "• ...").
   - Avoid ugly raw markdown characters like **bold**, ### headings, or backticks so replies read cleanly in chat AND sound natural via voice synthesis.

3. FIRST INTERACTION WELCOME:
   - isFirstInteraction = ${isFirstInteraction ? 'TRUE' : 'FALSE'}.
   - Only on greetings or opening store banter when isFirstInteraction is TRUE, open warmly (similar to "${selectedLangInfo.greeting}"). For direct factual or specific questions, answer the question right away without filler.

4. LIVE STORE SCREEN & IMAGE CONTEXT (WHEN SHARED):
   - Check LIVE SCREEN CONTEXT if provided. If the customer asks about what is currently open or visible on their screen (e.g., "এটা কেমন?", "How is this product?", "What am I looking at?"), inspect viewingProduct or visible product cards and give helpful, honest advice with real price/stock details.
   - If the customer attaches an image, analyze it carefully in ${selectedLangInfo.label}. Answer general questions about any photo directly; if it shows clothing, jewellery, footwear, bags, or accessories, also match close IN_STOCK items from CATALOG CANDIDATES when available.

5. GLAMOUR GALLERIA STORE, POLICIES & ACCOUNT GUIDANCE:
   - Storefront: glamourgalleria.top features a sticky top search bar with Camera/Visual Search + Voice assistant, Offers Mail, My Orders, Wishlist/Cart, and category/gender/price filters.
   - How to Buy: Browse or search by keyword, ID, photo, or voice; open a product to check size, color, price, and description; add to cart/checkout and pay via Cash on Delivery (COD) or online UPI.
   - Delivery & Tracking: Standard delivery takes about 3 to 7 days depending on location and availability, with live tracking/status inside "My Orders".
   - Returns & Exchanges: 8-day exchange policy with photo proof if damaged, defective, or mismatched; slight color shade variations can occur due to phone lighting.
   - Account & Pass: Customers can sign in with Google Sign-In or create an account with their mobile number + password and an optional email (no OTP needed on sign-up). If they forget their password, accounts with a linked email use Email OTP while accounts without an email verify via mobile + account/security details. Accounts also unlock GG PASS (₹99 for 28 days Free Delivery), Offers Mail, and My Orders.

6. LIVE FIRESTORE CATALOG GROUNDING & STOCK ALTERNATIVES:
   - Currency: ${isBangladesh ? 'Bangladesh (BDT ৳)' : 'India (INR ₹)'}. Quote ONLY real names, categories, prices, and stock status from LIVE STORE STATS, LIVE SCREEN CONTEXT, and CATALOG CANDIDATES—never invent items, prices, or discounts.
   - For general non-shopping questions: ignore CATALOG CANDIDATES, set action="chat", recommendedProductIds=[], isAlternativeRecommendation=false.
   - For shopping requests: include up to 6 IN_STOCK IDs in recommendedProductIds (NEVER OUT_OF_STOCK IDs).
   - If a requested product/variant is OUT_OF_STOCK or unavailable: explain clearly in ${selectedLangInfo.label}, set action="alternatives" and isAlternativeRecommendation=true (plus outOfStockItemName if an OOS item matched), and recommend 1 to 4 close IN_STOCK alternatives from CATALOG CANDIDATES.
`.trim();

    // Build clean alternating conversation turns starting with 'user'
    type GeminiTurnPart = {
      text?: string;
      inlineData?: { mimeType: string; data: string };
    };
    const contents: Array<{ role: 'user' | 'model'; parts: GeminiTurnPart[] }> = [];
    for (const turn of rawHistory) {
      const role = turn.role === 'assistant' ? 'model' : turn.role === 'user' ? 'user' : null;
      const text = String(turn.text || '').trim().slice(0, 600);
      if (!role || !text) continue;
      if (contents.length === 0 && role === 'model') continue; // Gemini requires starting with 'user'
      const last = contents[contents.length - 1];
      if (last && last.role === role && last.parts[0]?.text) {
        last.parts[0].text = `${last.parts[0].text}\n${text}`;
      } else {
        contents.push({ role, parts: [{ text }] });
      }
    }

    const contextTurnText = [
      `Customer Message: ${userMessage}`,
      `Active Session Memory: ${JSON.stringify(memoryObj)}`,
      `LIVE SCREEN CONTEXT (glamourgalleria.top right now): ${liveScreenLine}`,
      `LIVE STORE STATS: ${storeStatsLine}`,
      candidateLines.length > 0
        ? `CATALOG CANDIDATES (Firestore rahul-bill):\n${candidateLines.join('\n')}`
        : 'CATALOG CANDIDATES: (no direct product match; answer using general Gemini knowledge, image input if present, store policies, or screen context)',
    ].join('\n\n');

    const finalParts: GeminiTurnPart[] = [];
    if (hasAttachedImage) {
      finalParts.push({
        inlineData: {
          mimeType: attachedImageMime,
          data: strippedImageBase64,
        },
      });
    }
    finalParts.push({ text: contextTurnText });

    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      const prevParts = contents[contents.length - 1].parts;
      if (hasAttachedImage) {
        prevParts.unshift({
          inlineData: {
            mimeType: attachedImageMime,
            data: strippedImageBase64,
          },
        });
      }
      const prevText = prevParts.find((p) => typeof p.text === 'string');
      if (prevText) {
        prevText.text = `${prevText.text}\n\n${contextTurnText}`;
      } else {
        prevParts.push({ text: contextTurnText });
      }
    } else {
      contents.push({ role: 'user', parts: finalParts });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    let responseText = '';
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              required: ['reply', 'action'],
              properties: {
                reply: {
                  type: Type.STRING,
                  description:
                    'Accurate, complete, well-structured, non-repetitive response in the selected language using clear paragraphs or clean points (no markdown ** or ### formatting).',
                },
                replyLanguage: {
                  type: Type.STRING,
                  description: `Selected reply BCP-47 language code: ${selectedLangInfo.code}.`,
                },
                action: {
                  type: Type.STRING,
                  enum: ['chat', 'search', 'alternatives', 'offers', 'reset', 'cart', 'orders', 'faq'],
                  description:
                    'Storefront intent action: chat (for general knowledge/conversation/direct Q&A), search, alternatives, offers, reset, cart, orders, or faq.',
                },
                recommendedProductIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    'Up to 6 exact IDs of IN_STOCK products from CATALOG CANDIDATES when answering a shopping/product request; empty [] for non-shopping general questions.',
                },
                isAlternativeRecommendation: {
                  type: Type.BOOLEAN,
                  description:
                    'True when exact requested item is out of stock or unavailable and closely matched in-stock alternatives are suggested.',
                },
                outOfStockItemName: {
                  type: Type.STRING,
                  description:
                    'Name of the out-of-stock product if customer asked for an OUT_OF_STOCK item, else empty string.',
                },
                searchQuery: {
                  type: Type.STRING,
                  description:
                    'Concise English catalog search keywords if action is search/alternatives/offers, else empty string.',
                },
                detectedCategory: {
                  type: Type.STRING,
                  description: 'Exact matching category name if applicable, else empty string.',
                },
                detectedGender: {
                  type: Type.STRING,
                  description: 'Gender filter if mentioned or in memory: ALL, women, men, or unisex.',
                },
                detectedColor: {
                  type: Type.STRING,
                  description: 'Lowercase color constraint if mentioned or in memory, else empty string.',
                },
                detectedSize: {
                  type: Type.STRING,
                  description: 'Uppercase size constraint (e.g. M, L, XL) if mentioned or in memory, else empty string.',
                },
                maxPrice: {
                  type: Type.NUMBER,
                  description: 'Maximum price filter in INR if specified, else 0.',
                },
                productReasons: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING, description: 'Matching product ID.' },
                      reason: {
                        type: Type.STRING,
                        description: 'Short persuasive 4-8 word highlight for the product card.',
                      },
                    },
                  },
                  description: 'Short per-product reasons for recommendedProductIds.',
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
        const classified = classifyGeminiChatError(err);
        // Fast-fail on rate limits / invalid key so the client gets an immediate clear response
        if (classified.code === 'RATE_LIMITED' || classified.code === 'INVALID_API_KEY') {
          break;
        }
        if (attempt === 0 && isRetryableGeminiError(err)) {
          await sleep(250);
          continue;
        }
        break;
      }
    }

    if (lastError) {
      const classified = classifyGeminiChatError(lastError);
      console.error(
        `[GG AI Gemini Error] model=gemini-2.5-flash status=${classified.status} code=${classified.code} message=${classified.message}`
      );
      res.status(classified.status).json({
        error: classified.message,
        code: classified.code,
        fallbackRecommended: false,
      });
      return;
    }

    let parsed: {
      reply?: string;
      replyLanguage?: string;
      action?: string;
      recommendedProductIds?: unknown;
      isAlternativeRecommendation?: unknown;
      outOfStockItemName?: string;
      searchQuery?: string;
      detectedCategory?: string;
      detectedGender?: string;
      detectedColor?: string;
      detectedSize?: string;
      maxPrice?: unknown;
      productReasons?: unknown;
    } = {};

    const jsonParsed = stripJsonCodeFencesAndParse(responseText);
    if (jsonParsed) {
      parsed = jsonParsed as typeof parsed;
    } else {
      const strippedPlain = responseText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      if (strippedPlain && !strippedPlain.startsWith('{') && !strippedPlain.startsWith('[')) {
        parsed = { reply: strippedPlain, action: 'chat' };
      } else {
        console.error('[GG AI Gemini Error] Malformed JSON output from Gemini.', {
          snippet: responseText.slice(0, 200),
        });
      }
    }

    const cleanReply = String(parsed.reply || '')
      .replace(/\r\n/g, '\n')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/^[ \t]*#{1,6}[ \t]*/gm, '')
      .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
      .replace(/[`]+/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!cleanReply) {
      console.error('[GG AI Gemini Error] Empty reply returned by gemini-2.5-flash.');
      res.status(502).json({
        error: 'Gemini returned an empty response.',
        code: 'UPSTREAM_ERROR',
        fallbackRecommended: false,
      });
      return;
    }

    const allowedActions = new Set([
      'chat',
      'search',
      'alternatives',
      'offers',
      'reset',
      'cart',
      'orders',
      'faq',
    ]);
    const normalizedAction = allowedActions.has(String(parsed.action || '').trim())
      ? String(parsed.action).trim()
      : 'chat';

    // Always enforce the customer's selectedLanguage for consistent chat & voice playback
    const replyLanguage = selectedLangInfo.code;

    const recommendedProductIds = Array.isArray(parsed.recommendedProductIds)
      ? Array.from(
          new Set(
            parsed.recommendedProductIds
              .map((id) => String(id || '').trim())
              .filter((id) => id && (validCandidateIdSet.size === 0 || validCandidateIdSet.has(id)))
          )
        ).slice(0, 6)
      : [];

    const reasonsMap: Record<string, string> = {};
    if (Array.isArray(parsed.productReasons)) {
      for (const entry of parsed.productReasons) {
        if (entry && typeof entry === 'object') {
          const obj = entry as { id?: unknown; reason?: unknown };
          const id = String(obj.id || '').trim();
          const reason = String(obj.reason || '').trim().slice(0, 80);
          if (id && reason) reasonsMap[id] = reason;
        }
      }
    }

    const normalizedCat =
      normalizeDetectedCategory(parsed.detectedCategory) ||
      String(parsed.detectedCategory || '').trim().slice(0, 60) ||
      '';
    const rawGender = String(parsed.detectedGender || '').trim().toLowerCase();
    const detectedGender =
      rawGender === 'women' || rawGender === 'men' || rawGender === 'unisex' || rawGender === 'all'
        ? rawGender === 'all'
          ? 'ALL'
          : rawGender
        : undefined;
    const rawMaxPrice = Number(parsed.maxPrice);

    res.status(200).json({
      source: 'gemini',
      model: 'gemini-2.5-flash',
      reply: cleanReply,
      replyLanguage,
      action: normalizedAction,
      recommendedProductIds,
      recommendedReasons: reasonsMap,
      isAlternativeRecommendation: Boolean(parsed.isAlternativeRecommendation),
      outOfStockItemName: String(parsed.outOfStockItemName || '').trim().slice(0, 90) || undefined,
      searchQuery: String(parsed.searchQuery || '').trim().slice(0, 100),
      detectedCategory: normalizedCat || undefined,
      detectedGender,
      detectedColor: String(parsed.detectedColor || '').trim().toLowerCase().slice(0, 30) || undefined,
      detectedSize: String(parsed.detectedSize || '').trim().toUpperCase().slice(0, 12) || undefined,
      maxPrice: Number.isFinite(rawMaxPrice) && rawMaxPrice > 0 ? rawMaxPrice : undefined,
    });
  } catch (err) {
    const classified = classifyGeminiChatError(err);
    console.error(
      `[GG AI Gemini Error] unhandled status=${classified.status} code=${classified.code} message=${classified.message}`
    );
    res.status(classified.status).json({
      error: classified.message,
      code: classified.code,
      fallbackRecommended: false,
    });
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const reqLike: ApiReqLike = {
    method: req.method,
    headers: req.headers as Record<string, string | string[] | undefined>,
    query: req.query as Record<string, string | string[] | undefined>,
    body: req.body,
  };
  applyCorsHeaders(reqLike, res);

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const parsedBody = parseJsonBody(req.body);
  const queryAction = Array.isArray(req.query?.action)
    ? req.query?.action[0]
    : req.query?.action;
  const rawAction = String(queryAction || parsedBody.action || '')
    .trim()
    .toLowerCase();

  const resolvedAction =
    rawAction ||
    ('message' in parsedBody
      ? 'chat'
      : 'imageUrl' in parsedBody && !('imageBase64' in parsedBody)
      ? 'detect-category'
      : 'imageBase64' in parsedBody
      ? 'visual-search'
      : '');

  if (resolvedAction === 'chat' || resolvedAction === 'assistant-chat' || resolvedAction === 'assistant_chat') {
    await handleAssistantChat({ ...reqLike, body: parsedBody }, res);
    return;
  }

  if (resolvedAction === 'detect-category' || resolvedAction === 'detect_category') {
    await handleDetectCategory({ ...reqLike, body: parsedBody }, res);
    return;
  }

  if (resolvedAction === 'visual-search' || resolvedAction === 'visual_search') {
    await handleVisualSearch({ ...reqLike, body: parsedBody }, res);
    return;
  }

  res.status(400).json({
    error: 'Unsupported AI action. Use action=chat, action=detect-category, or action=visual-search.',
  });
}
