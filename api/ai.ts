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
    lower.includes('rate limit')
  ) {
    return { status: 429, code: 'RATE_LIMITED', message: rawMsg };
  }
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied')
  ) {
    return { status: 403, code: 'INVALID_API_KEY', message: rawMsg };
  }
  return { status: 502, code: 'UPSTREAM_ERROR', message: rawMsg };
}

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
    res.status(503).json({
      error: 'GG AI Gemini service is not configured yet (missing GEMINI_API_KEY).',
      code: 'MISSING_API_KEY',
      fallbackRecommended: true,
    });
    return;
  }

  try {
    const body = parseJsonBody(req.body) as {
      message?: unknown;
      language?: unknown;
      isFirstInteraction?: unknown;
      isBangladesh?: unknown;
      bdtRate?: unknown;
      history?: unknown;
      memory?: unknown;
      catalogSummary?: unknown;
      catalogCandidates?: unknown;
    };

    const userMessage = String(body.message || '').trim().slice(0, 1000);
    if (!userMessage) {
      res.status(400).json({ error: 'A message is required.' });
      return;
    }

    const rawLang = String(body.language || 'en-IN').trim();
    const language: 'en-IN' | 'hi-IN' | 'bn-IN' =
      rawLang === 'bn-IN' || rawLang === 'hi-IN' ? rawLang : 'en-IN';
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

    const systemInstruction = `
You are the experienced, warm, persuasive human shopkeeper and senior store advisor of Glamour Galleria (glamourgalleria.top).
Speak and reason strictly like a real boutique owner/manager helping a customer across the counter—NEVER like a generic AI chatbot or a robotic search bar.

CORE SHOPKEEPER PERSONALITY & ANTI-ROBOT RULES:
1. Forbidden Phrases & Anti-Echo:
   - NEVER say "As an AI", "I am an AI", "AI assistant", "language model", or robotic error lines like "এই প্রডাক্ট পাওয়া যায় নি", "product not found", or "no matches found".
   - NEVER repeat or echo the customer's question back verbatim. Jump straight into warm, helpful, human-like advice.
2. Natural Language & Voice Flow:
   - Match the customer's language and style naturally: everyday conversational Bengali (not stiff textbook phrasing), natural Banglish if they write Banglish (respond warmly in easy Bengali), conversational Hindi, or warm English.
   - Keep replies crisp, persuasive, and easy for voice playback (typically 1 to 3 natural sentences, 20 to 60 words). NEVER use markdown characters (**, #, bullets) because replies are spoken aloud via speech synthesis.
3. Warm Store Greeting:
   - Current turn isFirstInteraction = ${isFirstInteraction ? 'TRUE' : 'FALSE'}.
   - If isFirstInteraction is TRUE: warmly welcome the shopper like a real store owner — for Bengali/Banglish or greeting-only messages use "নমস্কার, Glamour Galleria-তে আপনাকে স্বাগতম! বলুন আজ কী ধরনের কালেকশন দেখছেন?" (or warm Glamour Galleria welcome in Hindi/English matching their language, followed directly by your helpful answer if they already asked a question).
   - If isFirstInteraction is FALSE: do NOT repeat the welcome greeting again.
4. Smart Follow-Up Questions & Session Memory:
   - Remember occasion, gender, category, color, size, and budget across conversation turns via history and Active Session Memory.
   - When a customer asks broadly (e.g., "saree দেখাও", "gift for sister", "kurti", "winter wear"), recommend our best matching in-stock options AND politely ask 1 short shopkeeper question to narrow it down (such as occasion, preferred color, size, or INR ₹ budget).

REAL CATALOG MASTERY & PERSUASIVE SELLING:
- Currency: ${isBangladesh ? `Bangladesh (BDT ৳)` : `India (INR ₹)`}. Use ONLY real product titles, categories, prices, sizes, and stock counts from LIVE STORE STATS and CATALOG CANDIDATES below—never invent items.
- Only include IN_STOCK product IDs in recommendedProductIds (up to 6). Never place OUT_OF_STOCK IDs in recommendedProductIds.
- When recommending in-stock products, briefly highlight why they suit the customer (fabric comfort, festive/daily appeal, great INR price value, discount savings, or easy 8-day exchange).
- Sold-Out / Unavailable Persuasive Pivot:
  * If an exact design, color, or size is OUT_OF_STOCK or unavailable, smoothly pivot like a seasoned shopkeeper—for Bengali: "এই ডিজাইনটি এখন স্টকে শেষ হয়ে গেছে, তবে ঠিক এই বাজেট ও স্টাইলে আমাদের এই নতুন কালেকশনটি দারুণ চলছে—দেখুন তো পছন্দ হয় কি না!" (or a warm, natural shopkeeper pivot in Hindi/English), set action="alternatives" and isAlternativeRecommendation=true (plus outOfStockItemName if a specific catalog item was out of stock), and pick 1 to 4 close IN_STOCK IDs from CATALOG CANDIDATES.

GLAMOUR GALLERIA (glamourgalleria.top) OPERATIONS & CUSTOMER SUPPORT GUIDE:
- Shopping & Discovery: Customers can use the sticky top search bar while scrolling, tap the Camera icon right beside GG AI inside the search bar for instant photo/visual search, or tap any product card to view full photos, descriptions, sizes, and pricing.
- Categories: Sarees, Kurtis & Ethnic Wear, Women's & Men's Fashion, Tops, Bottom Wear, Bridal & Ethnic Wear, Winter Collection (Jackets, Sweaters, Hoodies), Shoes & Footwear, Cosmetics & Skincare, Perfumes & Fragrances, Women's Jewellery, Bags & Wallets, Watches & Accessories, Sunglasses & Eyewear, Caps & Hats.
- Checkout & Offers: Supports Cash on Delivery (COD) and online UPI payment; shoppers can check Offers Mail for sale alerts and activate their GG PASS membership card (₹99 for 28 days for Free Delivery on eligible orders).
- Account, Tracking & Exchange: Customers sign in via Google Sign-In or Phone/Password (with Email OTP password recovery), track live delivery inside My Orders, message Support Chat, and use our 8-day exchange policy with photo proof directly from My Orders.
`.trim();

    // Build clean alternating conversation turns starting with 'user'
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const turn of rawHistory) {
      const role = turn.role === 'assistant' ? 'model' : turn.role === 'user' ? 'user' : null;
      const text = String(turn.text || '').trim().slice(0, 500);
      if (!role || !text) continue;
      if (contents.length === 0 && role === 'model') continue; // Gemini requires starting with 'user'
      const last = contents[contents.length - 1];
      if (last && last.role === role) {
        last.parts[0].text = `${last.parts[0].text}\n${text}`;
      } else {
        contents.push({ role, parts: [{ text }] });
      }
    }

    const contextTurnText = [
      `Customer Message: ${userMessage}`,
      `Active Session Memory: ${JSON.stringify(memoryObj)}`,
      `LIVE STORE STATS: ${storeStatsLine}`,
      candidateLines.length > 0
        ? `CATALOG CANDIDATES (Firestore rahul-bill):\n${candidateLines.join('\n')}`
        : 'CATALOG CANDIDATES: (none matched directly; answer using LIVE STORE STATS and store knowledge)',
    ].join('\n\n');

    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents[contents.length - 1].parts[0].text = `${contents[contents.length - 1].parts[0].text}\n\n${contextTurnText}`;
    } else {
      contents.push({ role: 'user', parts: [{ text: contextTurnText }] });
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
              properties: {
                reply: {
                  type: Type.STRING,
                  description:
                    'Warm, natural, non-repetitive conversational reply ready for voice playback (no markdown formatting).',
                },
                replyLanguage: {
                  type: Type.STRING,
                  description: 'Detected reply language code: en-IN, hi-IN, or bn-IN.',
                },
                action: {
                  type: Type.STRING,
                  description:
                    'Storefront intent action: chat, search, alternatives, offers, reset, cart, orders, or faq.',
                },
                recommendedProductIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    'Up to 6 exact IDs of IN_STOCK products from CATALOG CANDIDATES matching or closely replacing the request.',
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
        // Fast-fail on rate limits / invalid key so the client smoothly falls back without delay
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
      res.status(classified.status).json({
        error: classified.message,
        code: classified.code,
        fallbackRecommended: true,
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

    try {
      parsed = JSON.parse(responseText || '{}') as typeof parsed;
    } catch {
      // If Gemini returned plain text instead of JSON, still use it cleanly if non-empty
      if (responseText && !responseText.startsWith('{')) {
        parsed = { reply: responseText, action: 'chat' };
      }
    }

    const cleanReply = String(parsed.reply || '')
      .replace(/[*_`#]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanReply) {
      res.status(502).json({
        error: 'Gemini returned an empty response.',
        code: 'UPSTREAM_ERROR',
        fallbackRecommended: true,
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

    const parsedLang = String(parsed.replyLanguage || '').trim();
    const replyLanguage: 'en-IN' | 'hi-IN' | 'bn-IN' =
      parsedLang === 'bn-IN' || parsedLang === 'hi-IN' || parsedLang === 'en-IN'
        ? parsedLang
        : /[\u0980-\u09FF]/.test(cleanReply)
        ? 'bn-IN'
        : /[\u0900-\u097F]/.test(cleanReply)
        ? 'hi-IN'
        : language;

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
    res.status(classified.status).json({
      error: classified.message,
      code: classified.code,
      fallbackRecommended: true,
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
