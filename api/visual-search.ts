import { GoogleGenAI, Type } from '@google/genai';
import type { VercelRequest, VercelResponse } from '@vercel/node';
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

const ALLOWED_SUBCATEGORIES: Record<string, readonly string[]> = {
  "Women's Clothing": [
    'Lehenga',
    'Gown',
    'Salwar Kameez',
    'Jeans',
    'Trousers',
    'Skirt',
    'Co-ord Sets',
    'Dress',
  ],
  Saree: [
    'Silk Saree',
    'Cotton Saree',
    'Georgette Saree',
    'Chiffon Saree',
    'Banarasi Saree',
    'Tant Saree',
    'Organza Saree',
    'Party Wear Saree',
  ],
  Kurti: [
    'Straight Kurti',
    'Anarkali Kurti',
    'Alia Cut Kurti',
    'Naira Cut Kurti',
    'Short Kurti',
    'Kurti Pant Dupatta Set',
  ],
  Top: [
    'Crop Top',
    'T-Shirt',
    'Shirt',
    'Tunic',
    'Off-Shoulder Top',
    'Party Top',
  ],
  'Bottom Wear': [
    'Leggings',
    'Jeggings',
    'Palazzo',
    'Sharara',
    'Pants',
    'Denim Shorts',
  ],
  'Winter Collection': [
    'Hoodie',
    'Sweater',
    'Cardigan',
    'Jacket',
    'Shawl',
    'Woolen Kurti',
    'Muffler',
  ],
  'Nightwear & Loungewear': [
    'Night Suit',
    'Cotton Nighty',
    'Shorts Set',
    'Kaftan',
    'Slip Dress',
  ],
  'Activewear & Sportswear': [
    'Gym Leggings',
    'Sports Bra',
    'Track Pants',
    'Gym T-Shirt',
    'Yoga Mat',
  ],
  'Maternity & Nursing': [
    'Maternity Kurti',
    'Feeding Dress',
    'Nursing Bra',
    'Stretch Mark Cream',
  ],
  'Bridal & Ethnic Wear': [
    'Bridal Lehenga',
    'Banarasi Set',
    'Bridal Jewellery',
    'Chooda',
    'Kaleere',
    'Heavy Dupatta',
  ],
  "Women's Innerwear": [
    'Bra',
    'Panty',
    'Camisole',
    'Shapewear',
    'Thermal Innerwear',
  ],
  Shoes: [
    'Heels',
    'Flat Sandals',
    'Sneakers',
    'Loafers',
    'Boots',
    'Ethnic Jutti',
    'Kolhapuri',
  ],
  "Women's Jewellery": [
    'Necklace',
    'Earrings (Jhumka, Stud)',
    'Bangles',
    'Bracelet',
    'Ring',
    'Anklet',
    'Jewellery Set',
  ],
  Cosmetics: [
    'Foundation',
    'Lipstick',
    'Kajal',
    'Eyeliner',
    'Mascara',
    'Blush',
    'Compact Powder',
    'Nail Polish',
  ],
  'Cosmetics & Beauty Products': [
    'Foundation',
    'Lipstick',
    'Kajal',
    'Eyeliner',
    'Mascara',
    'Blush',
    'Compact Powder',
    'Nail Polish',
  ],
  Skincare: [
    'Face Wash',
    'Moisturizer',
    'Sunscreen',
    'Face Serum',
    'Sheet Mask',
    'Lip Balm',
    'Body Lotion',
    'Scrub',
  ],
  'Hair Care & Styling': [
    'Shampoo',
    'Conditioner',
    'Hair Oil',
    'Hair Serum',
    'Hair Dryer',
    'Straightener',
    'Curler',
  ],
  'Personal Care & Hygiene': [
    'Sanitary Pad',
    'Menstrual Cup',
    'Panty Liner',
    'Intimate Wash',
    'Razor',
    'Hair Removal Cream',
  ],
  'Perfumes & Fragrances': [
    'Perfume (EDP/EDT)',
    'Body Mist',
    'Deodorant',
    'Roll-On',
    'Attar',
  ],
  'Fashion Accessories': [
    'Sunglasses',
    'Watch',
    'Belt',
    'Hair Clip',
    'Scrunchie',
    'Dupatta / Scarf',
  ],
  'Bags & Wallets': [
    'Handbag',
    'Sling Bag',
    'Tote Bag',
    'Backpack',
    'Clutch Bag',
    'Wallet',
    'Cosmetic Pouch',
    'Card Holder',
  ],
};

function normalizeCategory(raw?: string | null): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned) return '';
  for (const cat of ALLOWED_PRODUCT_CATEGORIES) {
    if (cat.toLowerCase() === cleaned) return cat;
  }
  for (const cat of ALLOWED_PRODUCT_CATEGORIES) {
    if (cleaned.includes(cat.toLowerCase()) || cat.toLowerCase().includes(cleaned)) {
      return cat;
    }
  }
  return '';
}

function normalizeSubCategory(category: string, raw?: string | null): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned || !category) return '';
  const options = ALLOWED_SUBCATEGORIES[category] || [];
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

export async function handleVisualSearch(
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
      error: 'Visual search AI is not configured (missing GEMINI_API_KEY).',
    });
    return;
  }

  try {
    const body = (req.body || {}) as {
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

    const subCatGuide = Object.entries(ALLOWED_SUBCATEGORIES)
      .map(([cat, subs]) => `${cat}: ${subs.join(', ')}`)
      .join('\n');

    const promptText = [
      'Analyze this customer-uploaded shopping photo to help match similar fashion, beauty, jewellery, footwear, or bag products in an online women-focused boutique (even when products are ~50-60% visually similar rather than identical).',
      filename ? `Filename hint: ${filename}` : '',
      `Main Categories: ${ALLOWED_PRODUCT_CATEGORIES.join(' | ')}`,
      `Sub-Categories per Main Category:\n${subCatGuide}`,
      'Return matching category, best matching subCategory from the list above (if clear), primary and close shade colors (lowercase English, e.g. ["pink", "rose", "magenta"]), visual pattern (e.g. "solid", "floral", "embroidered", "printed", "striped", "zari", "sequin", "plain"), overall style (e.g. "ethnic", "western", "bridal", "casual", "party", "traditional"), brightness ("light", "medium", or "dark"), 6-12 descriptive search keywords (fabric, cut/shape, sleeve/fit, pattern, item type, occasion), whether it appears to be gold/gold-plated jewellery or gold-toned ethnic wear (isGold boolean), and a concise 3-6 word summary.',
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
            systemInstruction:
              'You are a visual product search assistant for an Indian fashion & beauty storefront. Return strict valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  description: 'Best matching main category from the allowed list.',
                },
                subCategory: {
                  type: Type.STRING,
                  description: 'Best matching English sub-category from the list.',
                },
                colors: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Primary and closely related colors visible in the product (lowercase).',
                },
                pattern: {
                  type: Type.STRING,
                  description: 'Visual surface pattern such as solid, floral, embroidered, printed, zari, striped, sequin.',
                },
                style: {
                  type: Type.STRING,
                  description: 'Fashion style such as ethnic, western, bridal, casual, party, traditional.',
                },
                brightness: {
                  type: Type.STRING,
                  description: 'Overall brightness tone: light, medium, or dark.',
                },
                keywords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Descriptive fashion/beauty/material/shape/style keywords.',
                },
                isGold: {
                  type: Type.BOOLEAN,
                  description: 'True if this is gold jewellery or gold-toned item.',
                },
                summary: {
                  type: Type.STRING,
                  description: 'Short 3-6 word summary of what is in the photo.',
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
      colors?: unknown;
      pattern?: unknown;
      style?: unknown;
      brightness?: unknown;
      keywords?: unknown;
      isGold?: unknown;
      summary?: string;
    };

    const category = normalizeCategory(parsed.category);
    const subCategory = normalizeSubCategory(category, parsed.subCategory);
    const colors = Array.isArray(parsed.colors)
      ? parsed.colors
          .map((c) => String(c || '').trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 6)
      : [];
    const pattern = String(parsed.pattern || '').trim().toLowerCase().slice(0, 40);
    const style = String(parsed.style || '').trim().toLowerCase().slice(0, 40);
    const brightness = String(parsed.brightness || '').trim().toLowerCase().slice(0, 20);
    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords
          .map((k) => String(k || '').trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 14)
      : [];
    const isGold = Boolean(parsed.isGold);
    const summary = String(parsed.summary || '').trim().slice(0, 80);

    res.status(200).json({
      category,
      subCategory,
      colors,
      pattern,
      style,
      brightness,
      keywords,
      isGold,
      summary,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to analyze uploaded image.';
    res.status(500).json({ error: message });
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await handleVisualSearch(
    {
      method: req.method,
      headers: req.headers as Record<string, string | string[] | undefined>,
      query: req.query as Record<string, string | string[] | undefined>,
      body: req.body,
    },
    res
  );
}
