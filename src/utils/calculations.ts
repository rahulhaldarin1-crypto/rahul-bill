import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import {
  AdminAccessAccount,
  AdminAccountPermissions,
  AdminPanelControlConfig,
  AdminPaymentSettings,
  BangladeshConfig,
  BusinessSettings,
  CustomerOrder,
  DeliverySubscription,
  HighlightConfig,
  Invoice,
  InvoiceLineItem,
  OrderTrackingStatus,
  Product,
  ProductAudience,
  SellerPublicPaymentProfile,
  SubscriptionStatus,
  ViewPanelConfig,
  WorkspaceData,
} from '../types/business';

export const DEFAULT_ADMIN_UPI_ID = 'rahulhaldar189941@axl';
export const CHECKOUT_UPI_ID = DEFAULT_ADMIN_UPI_ID;
export const HIGHLIGHT_UPI_ID = DEFAULT_ADMIN_UPI_ID;
export const WHATSAPP_SUPPORT_PHONE = '919332578394';
export const COD_DELIVERY_CHARGE_PER_ITEM = 50;

export const MASTER_ADMIN_EMAIL = 'rahulhaldar.in@gmail.com';

export const ALLOWED_ADMIN_EMAILS = [
  'rahulhaldar.in@gmail.com',
  'rahulhaldar.in1@gmail.com',
  'mohontopuja27@gmail.com',
  'ejaddarsudip402@gmail.com',
] as const;

export const DEFAULT_FULL_ADMIN_PERMISSIONS: AdminAccountPermissions = {
  viewOnly: false,
  manageOrders: true,
  manageClientsAndBilling: true,
  manageProducts: true,
  manageSellerHub: true,
  manageSupportAndMail: true,
  manageStoreControls: true,
  allowDelete: true,
};

export const DEFAULT_VIEW_ONLY_PERMISSIONS: AdminAccountPermissions = {
  viewOnly: true,
  manageOrders: false,
  manageClientsAndBilling: false,
  manageProducts: false,
  manageSellerHub: false,
  manageSupportAndMail: false,
  manageStoreControls: false,
  allowDelete: false,
};

export function isMasterAdminEmail(email?: string | null): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  return normalized === MASTER_ADMIN_EMAIL;
}

export function normalizeAdminPermissions(
  raw?: Partial<AdminAccountPermissions> | null,
  isMaster = false
): AdminAccountPermissions {
  if (isMaster) {
    return { ...DEFAULT_FULL_ADMIN_PERMISSIONS };
  }
  const viewOnly = Boolean(raw?.viewOnly);
  if (viewOnly) {
    return { ...DEFAULT_VIEW_ONLY_PERMISSIONS };
  }
  return {
    viewOnly: false,
    manageOrders: raw?.manageOrders !== false,
    manageClientsAndBilling: raw?.manageClientsAndBilling !== false,
    manageProducts: raw?.manageProducts !== false,
    manageSellerHub: raw?.manageSellerHub !== false,
    manageSupportAndMail: raw?.manageSupportAndMail !== false,
    manageStoreControls: raw?.manageStoreControls !== false,
    allowDelete: raw?.allowDelete !== false,
  };
}

export const DEFAULT_ADMIN_PANEL_ACCOUNTS: AdminAccessAccount[] =
  ALLOWED_ADMIN_EMAILS.map((email) => {
    const master = isMasterAdminEmail(email);
    return {
      id: `adm-${email.replace(/[^a-z0-9]/g, '-')}`,
      email,
      enabled: true,
      isMaster: master,
      permissions: { ...DEFAULT_FULL_ADMIN_PERMISSIONS },
    };
  });

export function normalizeAdminPanelControl(
  raw?: Partial<AdminPanelControlConfig> | null
): AdminPanelControlConfig {
  const hasExplicitList = Boolean(raw && Array.isArray(raw.accounts));
  const sourceList = hasExplicitList
    ? raw!.accounts!
    : DEFAULT_ADMIN_PANEL_ACCOUNTS;

  const byEmail = new Map<string, AdminAccessAccount>();
  for (const item of sourceList) {
    if (!item || typeof item !== 'object') continue;
    const email = String(item.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) continue;
    const master = isMasterAdminEmail(email);
    if (byEmail.has(email) && !master) continue;
    byEmail.set(email, {
      id:
        String(item.id || '').trim() ||
        `adm-${email.replace(/[^a-z0-9]/g, '-')}`,
      email,
      enabled: master ? true : item.enabled !== false,
      isMaster: master,
      permissions: normalizeAdminPermissions(item.permissions, master),
      addedAt: item.addedAt,
      updatedAt: item.updatedAt,
    });
  }

  // Always guarantee Master Admin exists, enabled, and unrestricted
  byEmail.set(MASTER_ADMIN_EMAIL, {
    id:
      byEmail.get(MASTER_ADMIN_EMAIL)?.id ||
      `adm-${MASTER_ADMIN_EMAIL.replace(/[^a-z0-9]/g, '-')}`,
    email: MASTER_ADMIN_EMAIL,
    enabled: true,
    isMaster: true,
    permissions: { ...DEFAULT_FULL_ADMIN_PERMISSIONS },
    addedAt: byEmail.get(MASTER_ADMIN_EMAIL)?.addedAt,
    updatedAt: byEmail.get(MASTER_ADMIN_EMAIL)?.updatedAt,
  });

  const ordered: AdminAccessAccount[] = [];
  const masterAcc = byEmail.get(MASTER_ADMIN_EMAIL)!;
  ordered.push(masterAcc);
  for (const [email, acc] of byEmail.entries()) {
    if (email !== MASTER_ADMIN_EMAIL) {
      ordered.push(acc);
    }
  }

  return {
    accounts: ordered,
    updatedAt: String(raw?.updatedAt || ''),
    updatedBy: String(raw?.updatedBy || ''),
  };
}

export interface ResolvedAdminAccess {
  allowed: boolean;
  reason: 'ok' | 'not_authorized' | 'disabled';
  email: string;
  isMaster: boolean;
  account: AdminAccessAccount | null;
  permissions: AdminAccountPermissions;
}

export function resolveAdminAccountAccess(
  email?: string | null,
  control?: Partial<AdminPanelControlConfig> | null
): ResolvedAdminAccess {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const normalizedControl = normalizeAdminPanelControl(control);

  if (!normalizedEmail) {
    return {
      allowed: false,
      reason: 'not_authorized',
      email: '',
      isMaster: false,
      account: null,
      permissions: { ...DEFAULT_VIEW_ONLY_PERMISSIONS },
    };
  }

  if (isMasterAdminEmail(normalizedEmail)) {
    const masterAcc =
      normalizedControl.accounts.find((a) => a.isMaster) ||
      DEFAULT_ADMIN_PANEL_ACCOUNTS[0];
    return {
      allowed: true,
      reason: 'ok',
      email: normalizedEmail,
      isMaster: true,
      account: masterAcc,
      permissions: { ...DEFAULT_FULL_ADMIN_PERMISSIONS },
    };
  }

  const matched = normalizedControl.accounts.find(
    (a) => a.email.trim().toLowerCase() === normalizedEmail
  );
  if (!matched) {
    return {
      allowed: false,
      reason: 'not_authorized',
      email: normalizedEmail,
      isMaster: false,
      account: null,
      permissions: { ...DEFAULT_VIEW_ONLY_PERMISSIONS },
    };
  }

  if (!matched.enabled) {
    return {
      allowed: false,
      reason: 'disabled',
      email: normalizedEmail,
      isMaster: false,
      account: matched,
      permissions: { ...DEFAULT_VIEW_ONLY_PERMISSIONS },
    };
  }

  return {
    allowed: true,
    reason: 'ok',
    email: normalizedEmail,
    isMaster: false,
    account: matched,
    permissions: normalizeAdminPermissions(matched.permissions, false),
  };
}

export function isAuthorizedAdminEmail(
  email?: string | null,
  control?: Partial<AdminPanelControlConfig> | null
): boolean {
  return resolveAdminAccountAccess(email, control).allowed;
}

export function computeCategoryScore(
  searches = 0,
  views = 0,
  orders = 0
): number {
  return Math.max(0, searches * 1 + views * 2 + orders * 5);
}

export const ADMIN_OTP_EMAIL = 'rahulhaldar.in@gmail.com';
export const ADMIN_OTP_WINDOW_MS = 24 * 60 * 60 * 1000;
export const OTP_EXPIRY_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_SEC = 30;
export const OTP_MAX_ATTEMPTS = 5;

export function validateGmailAddress(raw?: string): {
  valid: boolean;
  email: string;
  error?: string;
} {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned) {
    return {
      valid: false,
      email: '',
      error: 'Please enter your @gmail.com email address for OTP verification.',
    };
  }
  if (!/^[a-z0-9._%+-]+@gmail\.com$/i.test(cleaned)) {
    return {
      valid: false,
      email: cleaned,
      error: 'Please enter a valid Gmail address ending with @gmail.com.',
    };
  }
  return { valid: true, email: cleaned };
}

export function isAdminOtpWindowValid(lastVerifiedAt?: string): boolean {
  if (!lastVerifiedAt || !String(lastVerifiedAt).trim()) return false;
  const ts = Date.parse(lastVerifiedAt);
  if (Number.isNaN(ts)) return false;
  const elapsed = Date.now() - ts;
  return elapsed >= 0 && elapsed < ADMIN_OTP_WINDOW_MS;
}

export const PRODUCT_CATEGORIES = [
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

export const PRODUCT_AUDIENCE_OPTIONS: readonly ProductAudience[] = [
  'Women',
  'Men',
  'Both / Unisex',
];

export const MEN_PRODUCT_CATEGORIES = [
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
] as const;

export const UNISEX_PRODUCT_CATEGORIES = [
  'Perfumes & Fragrances',
  'Sunglasses & Eyewear',
  'Bags & Backpacks',
  'Caps & Hats',
  'Watches & Accessories',
  'Footwear',
  'Winter Collection',
  'Activewear & Sportswear',
  'Skincare',
] as const;

export const ALL_PRESET_PRODUCT_CATEGORIES: readonly string[] = Array.from(
  new Set<string>([
    ...PRODUCT_CATEGORIES,
    ...MEN_PRODUCT_CATEGORIES,
    ...UNISEX_PRODUCT_CATEGORIES,
  ])
);

export function getCategoriesForAudience(
  audience?: ProductAudience
): readonly string[] {
  if (audience === 'Men') return MEN_PRODUCT_CATEGORIES;
  if (audience === 'Both / Unisex') return UNISEX_PRODUCT_CATEGORIES;
  return PRODUCT_CATEGORIES;
}

const WOMEN_CAT_SET = new Set<string>(PRODUCT_CATEGORIES);
const MEN_CAT_SET = new Set<string>(MEN_PRODUCT_CATEGORIES);
const UNISEX_CAT_SET = new Set<string>(UNISEX_PRODUCT_CATEGORIES);

export function inferProductAudience(
  prod?: { audience?: ProductAudience; category?: string } | null
): ProductAudience {
  if (
    prod?.audience === 'Women' ||
    prod?.audience === 'Men' ||
    prod?.audience === 'Both / Unisex'
  ) {
    return prod.audience;
  }
  const cat = String(prod?.category || '').trim();
  if (!cat) return 'Women';
  if (WOMEN_CAT_SET.has(cat)) return 'Women';
  if (MEN_CAT_SET.has(cat)) return 'Men';
  if (UNISEX_CAT_SET.has(cat)) return 'Both / Unisex';
  return 'Women';
}

export const PRODUCT_CATEGORY_ITEM_KEYWORDS: Record<string, readonly string[]> = {
  "Women's Clothing": [
    'lehenga', 'gown', 'salwar kameez', 'jeans', 'trouser', 'trousers', 'skirt', 'co-ord set', 'co-ord sets', 'coord set', 'dress',
    'লেহেঙ্গা', 'গাউন', 'সালোয়ার কামিজ', 'জিন্স', 'ট্রাউজার', 'স্কার্ট', 'কো-অর্ড সেট', 'ড্রেস',
  ],
  Saree: [
    'saree', 'silk saree', 'cotton saree', 'banarasi', 'banarasi saree', 'georgette', 'georgette saree', 'organza', 'organza saree', 'chiffon', 'chiffon saree', 'tant', 'tant saree', 'party wear saree', 'ready to wear saree', 'ready-to-wear',
    'শাড়ি', 'সিল্ক', 'কটন', 'বেনারসি', 'জর্জেট', 'অর্গানজা', 'শিফন', 'তাঁত', 'রেডি-টু-ওয়্যার শাড়ি',
  ],
  Top: [
    'top', 'tops', 'crop top', 't-shirt', 'tshirt', 'shirt', 'tunic', 'off-shoulder top', 'off shoulder top', 'party top', 'peplum', 'blouse', 'tank top',
    'টপ', 'ক্রপ টপ', 'টি-শার্ট', 'শার্ট', 'টিউনিক', 'পেপলাম টপ', 'ব্লাউজ', 'ট্যাঙ্ক টপ',
  ],
  Kurti: [
    'kurti', 'kurta', 'straight kurti', 'anarkali', 'anarkali kurti', 'alia cut', 'alia cut kurti', 'naira cut', 'naira cut kurti', 'short kurti', 'kurti pant dupatta set', 'a-line kurti', 'kurti palazzo', 'kurti pant', 'ethnic set',
    'কুর্তি', 'স্ট্রেট কুর্তি', 'আনারকলি', 'এ-লাইন কুর্তি', 'কুর্তি পালাজো', 'কুর্তি প্যান্ট সেট', 'এথনিক সেট',
  ],
  'Bottom Wear': [
    'leggings', 'jeggings', 'palazzo', 'sharara', 'pant', 'pants', 'denim shorts', 'bottom wear',
    'লেগিংস', 'জেগিংস', 'পালাজো', 'শারারা', 'প্যান্ট', 'ডেনিম শর্টস',
  ],
  'Winter Collection': [
    'sweater', 'cardigan', 'shrug', 'hoodie', 'sweatshirt', 'jacket', 'coat', 'shawl', 'woolen', 'woolen kurti', 'muffler', 'winter',
    'সোয়েটার', 'কার্ডিগান', 'শ্রাগ', 'হুডি', 'সোয়েটশার্ট', 'জ্যাকেট', 'কোট', 'শাল', 'চাদর', 'উলেন কুর্তি', 'মাফলার',
  ],
  'Nightwear & Loungewear': [
    'night suit', 'cotton nighty', 'nighty', 'shorts set', 'kaftan', 'slip dress', 'nightwear', 'loungewear', 'pajama',
    'নাইট স্যুট', 'কটন নাইটি', 'নাইটি', 'শর্টস সেট', 'কাফতান', 'স্লিপ ড্রেস',
  ],
  'Activewear & Sportswear': [
    'gym leggings', 'sports bra', 'track pant', 'track pants', 'gym t-shirt', 'yoga mat', 'activewear', 'sportswear',
    'জিম লেগিংস', 'স্পোর্টস ব্রা', 'ট্র্যাক প্যান্ট', 'জিম টি-শার্ট', 'ইয়োগা ম্যাট',
  ],
  'Maternity & Nursing': [
    'maternity kurti', 'feeding dress', 'nursing bra', 'stretch mark cream', 'maternity', 'nursing',
    'ম্যাটারনিটি কুর্তি', 'ফিডিং ড্রেস', 'নার্সিং ব্রা', 'স্ট্রেচ মার্ক ক্রিম',
  ],
  'Bridal & Ethnic Wear': [
    'bridal lehenga', 'banarasi set', 'bridal jewellery', 'chooda', 'kaleere', 'heavy dupatta', 'bridal', 'wedding',
    'ব্রাইডাল লেহেঙ্গা', 'বেনারসি সেট', 'ব্রাইডাল জুয়েলারি', 'চুড়া', 'কালীরে', 'হেভি দোপাট্টা',
  ],
  Cosmetics: [
    'lipstick', 'lip gloss', 'kajal', 'eyeliner', 'mascara', 'eyeshadow', 'foundation', 'concealer', 'compact powder', 'blush', 'highlighter', 'makeup', 'nail polish',
    'লিপস্টিক', 'লিপ গ্লস', 'কাজল', 'আইলাইনার', 'মাস্কারা', 'আইশ্যাডো', 'ফাউন্ডেশন', 'কনসিলার', 'কম্প্যাক্ট পাউডার', 'ব্লাশ', 'হাইলাইটার', 'মেকআপ', 'নেল পলিশ',
  ],
  'Cosmetics & Beauty Products': [
    'lipstick', 'lip gloss', 'kajal', 'eyeliner', 'mascara', 'eyeshadow', 'foundation', 'concealer', 'compact powder', 'blush', 'highlighter', 'makeup', 'nail polish', 'beauty',
    'লিপস্টিক', 'লিপ গ্লস', 'কাজল', 'আইলাইনার', 'মাস্কারা', 'আইশ্যাডো', 'ফাউন্ডেশন', 'কনসিলার', 'কম্প্যাক্ট পাউডার', 'ব্লাশ', 'হাইলাইটার', 'মেকআপ', 'নেল পলিশ',
  ],
  Skincare: [
    'facewash', 'face wash', 'moisturizer', 'sunscreen', 'face serum', 'sheet mask', 'lip balm', 'body lotion', 'scrub', 'skincare',
    'ফেসওয়াশ', 'ময়েশ্চারাইজার', 'সানস্ক্রিন', 'ফেস সিরাম', 'শিট মাস্ক', 'লিপ বাম', 'বডি লোশন', 'স্ক্রাব',
  ],
  'Hair Care & Styling': [
    'shampoo', 'conditioner', 'hair oil', 'hair serum', 'hair dryer', 'straightener', 'curler', 'hair care',
    'শ্যাম্পু', 'কন্ডিশনার', 'হেয়ার অয়েল', 'হেয়ার সিরাম', 'হেয়ার ড্রায়ার', 'স্ট্রেইটনার', 'কার্লার',
  ],
  'Perfumes & Fragrances': [
    'perfume', 'edp', 'edt', 'body mist', 'roll-on', 'roll on', 'deodorant', 'attar', 'fragrance', 'scent',
    'পারফিউম', 'বডি মিস্ট', 'রোল-অন', 'ডিওডোরেন্ট', 'আতর',
  ],
  'Personal Care & Hygiene': [
    'sanitary pad', 'menstrual cup', 'panty liner', 'intimate wash', 'razor', 'hair removal cream', 'hygiene',
    'স্যানিটারি প্যাড', 'মেন্সট্রুয়াল কাপ', 'প্যান্টি লাইনার', 'ইন্টিমেট ওয়াশ', 'রেজার', 'হেয়ার রিমুভাল ক্রিম',
  ],
  "Women's Innerwear": [
    'bra', 'panty', 'panties', 'lingerie set', 'shapewear', 'camisole', 'thermal innerwear', 'innerwear',
    'ব্রা', 'প্যান্টি', 'লিনজেরি সেট', 'শেপওয়্যার', 'ক্যামিসোল', 'থার্মাল ইনারওয়্যার',
  ],
  "Women's Jewellery": [
    'necklace', 'choker', 'earrings', 'jhumka', 'stud', 'bangles', 'bracelet', 'ring', 'anklet', 'payel', 'jewellery set', 'mangalsutra', 'nose pin', 'hair clip', 'jewellery', 'jewelry', 'gold',
    'নেকলেস', 'চোকার', 'কানের দুল', 'ঝুমকা', 'বালা', 'চুড়ি', 'ব্রেসলেট', 'আংটি', 'পায়েল', 'মঙ্গলসূত্র', 'নাকফুল', 'হেয়ার ক্লিপ', 'জুয়েলারি সেট',
  ],
  'Bags & Wallets': [
    'handbag', 'sling bag', 'tote bag', 'backpack', 'clutch bag', 'clutch', 'wallet', 'cosmetic pouch', 'card holder', 'purse',
    'হ্যান্ডব্যাগ', 'স্লিং ব্যাগ', 'টোট ব্যাগ', 'ব্যাকপ্যাক', 'ক্লাচ ব্যাগ', 'ওয়ালেট', 'কসমেটিক পাউচ', 'কার্ড হোল্ডার',
  ],
  Shoes: [
    'heels', 'sandal', 'sandals', 'flat sandals', 'flats', 'sneakers', 'loafers', 'boots', 'ethnic jutti', 'jutti', 'juttis', 'kolhapuri', 'mojari', 'sports shoes', 'wedge', 'shoes', 'footwear',
    'হিলস', 'স্যান্ডেল', 'ফ্ল্যাট জুতো', 'স্নিকার্স', 'লোফার', 'স্পোর্টস সু', 'জুতি', 'কোলাপুরি', 'মোজারি', 'বুটস', 'ওয়েজ', 'জুতো',
  ],
  'Fashion Accessories': [
    'sunglasses', 'belt', 'scarf', 'stole', 'dupatta', 'watch', 'hair clip', 'hair band', 'scrunchie', 'accessories',
    'সানগ্লাস', 'বেল্ট', 'স্কার্ফ', 'স্টোল', 'দোপাট্টা', 'ওড়না', 'ঘড়ি', 'হেয়ার ক্লিপ', 'হেয়ার ব্যান্ড', 'স্ক্রাঞ্চি',
  ],
};

export const PRODUCT_SUBCATEGORIES: Record<string, readonly string[]> = {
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
  Jacket: [
    'Puffer Jacket',
    'Denim Jacket',
    'Leather / Faux Leather Jacket',
    'Bomber Jacket',
    'Windcheater',
  ],
  Sweater: [
    'Crew Neck Sweater',
    'V-Neck Sweater',
    'Turtleneck',
    'Knitted Pullover',
    'Zipper Sweater',
  ],
  Trouser: [
    'Formal Trouser',
    'Chinos',
    'Cargo Trouser',
    'Pleated Trouser',
  ],
  'Half Pant': [
    'Cotton Shorts',
    'Denim Shorts',
    'Sports / Gym Shorts',
    'Cargo Shorts',
  ],
  'Full Pant': [
    'Casual Full Pant',
    'Track / Jogger Pant',
    'Cargo Pant',
    'Formal Pant',
  ],
  Shirts: [
    'Formal Shirt',
    'Casual Shirt',
    'Checked Shirt',
    'Denim Shirt',
    'Linen Shirt',
  ],
  'T-Shirts': [
    'Round Neck T-Shirt',
    'Polo T-Shirt',
    'Oversized T-Shirt',
    'Printed T-Shirt',
    'Full Sleeve T-Shirt',
  ],
  Jeans: [
    'Slim Fit Jeans',
    'Regular Fit Jeans',
    'Relaxed / Baggy Jeans',
    'Stretch Jeans',
  ],
  "Men's Ethnic / Kurta": [
    'Cotton Kurta',
    'Kurta Pajama Set',
    'Nehru Jacket',
    'Festive Sherwani / Kurta',
  ],
  'Watches & Accessories': [
    'Analog Watch',
    'Digital / Smart Watch',
    'Leather Belt',
    'Wallet & Combo',
    'Bracelet / Chain',
  ],
  "Men's Perfumes & Grooming": [
    'Perfume (EDP/EDT)',
    'Deodorant / Body Spray',
    'Beard Oil & Grooming',
    'Face Wash & Grooming Kit',
  ],
  Footwear: [
    'Sneakers',
    'Sports Shoes',
    'Formal Shoes',
    'Loafers',
    'Sandals & Slippers',
    'Boots',
  ],
  'Sunglasses & Eyewear': [
    'Aviator Sunglasses',
    'Wayfarer Sunglasses',
    'Polarized Sunglasses',
    'Blue-Cut / Fashion Frames',
  ],
  'Bags & Backpacks': [
    'Travel Backpack',
    'Laptop Backpack',
    'Sling / Crossbody Bag',
    'Duffel Bag',
    'Wallet & Pouch',
  ],
  'Caps & Hats': [
    'Baseball Cap',
    'Bucket Hat',
    'Beanie / Winter Cap',
    'Sports Visor',
  ],
};

export function getSubCategoriesForCategory(
  category?: string
): readonly string[] {
  const key = String(category || '').trim();
  if (!key) return [];
  if (PRODUCT_SUBCATEGORIES[key]) return PRODUCT_SUBCATEGORIES[key];
  const lower = key.toLowerCase();
  const matchedEntry = Object.entries(PRODUCT_SUBCATEGORIES).find(
    ([cat]) => cat.toLowerCase() === lower
  );
  return matchedEntry ? matchedEntry[1] : [];
}

export function normalizeSubCategoryForCategory(
  category?: string,
  rawSubCategory?: string | null
): string | undefined {
  const cleaned = String(rawSubCategory || '').trim();
  if (!cleaned) return undefined;
  const allowed = getSubCategoriesForCategory(category);
  if (allowed.length === 0) return cleaned;
  const lower = cleaned.toLowerCase();
  const exact = allowed.find((sub) => sub.toLowerCase() === lower);
  if (exact) return exact;
  const partial = allowed.find(
    (sub) =>
      sub.toLowerCase().includes(lower) || lower.includes(sub.toLowerCase())
  );
  return partial;
}

const SUBCATEGORY_MATCH_ALIASES: Record<string, readonly string[]> = {
  'co-ord sets': ['co-ord', 'coord', 'co ord'],
  'off-shoulder top': ['off-shoulder', 'off shoulder', 'offshoulder'],
  't-shirt': ['t-shirt', 'tshirt', 't shirt'],
  'gym t-shirt': ['gym t-shirt', 'gym tshirt', 'gym tee'],
  'roll-on': ['roll-on', 'roll on', 'rollon'],
  'earrings (jhumka, stud)': ['earring', 'earrings', 'jhumka', 'jhumkas', 'stud', 'studs'],
  'perfume (edp/edt)': ['perfume', 'edp', 'edt', 'eau de parfum', 'eau de toilette'],
  'dupatta / scarf': ['dupatta', 'scarf', 'stole'],
  'ethnic jutti': ['jutti', 'juttis', 'mojari'],
  'flat sandals': ['flat sandal', 'flat sandals', 'flats'],
  'face wash': ['face wash', 'facewash'],
  'jeans': ['jeans', 'denim'],
  'trousers': ['trouser', 'trousers'],
  'leggings': ['legging', 'leggings'],
  'jeggings': ['jegging', 'jeggings'],
  'pants': ['pant', 'pants'],
  'track pants': ['track pant', 'track pants', 'trackpant'],
  'bangles': ['bangle', 'bangles'],
  'sneakers': ['sneaker', 'sneakers'],
  'loafers': ['loafer', 'loafers'],
  'boots': ['boot', 'boots'],
  'heels': ['heel', 'heels'],
  'sunglasses': ['sunglass', 'sunglasses'],
  'anklet': ['anklet', 'anklets', 'payel'],
};

export function matchesProductSubCategory(
  item: {
    category?: string;
    subCategory?: string;
    name?: string;
    description?: string;
  },
  targetSubCategory?: string
): boolean {
  const target = String(targetSubCategory || '').trim();
  if (!target || target.toUpperCase() === 'ALL') return true;

  const targetLower = target.toLowerCase();
  const itemSub = String(item.subCategory || '').trim().toLowerCase();
  if (itemSub) {
    if (itemSub === targetLower) return true;
    if (itemSub.includes(targetLower) || targetLower.includes(itemSub)) {
      return true;
    }
    return false;
  }

  // Fallback for legacy catalog items saved before subCategory existed
  const haystack = `${item.name || ''} ${item.description || ''}`
    .toLowerCase()
    .replace(/[_-]+/g, ' ');
  const aliases = SUBCATEGORY_MATCH_ALIASES[targetLower] || [];
  if (aliases.some((alias) => haystack.includes(alias.replace(/[_-]+/g, ' ')))) {
    return true;
  }
  const cleanPhrase = targetLower.replace(/\([^)]*\)/g, '').replace(/[/-]+/g, ' ').trim();
  if (cleanPhrase && haystack.includes(cleanPhrase)) {
    return true;
  }
  return false;
}

export const DEFAULT_PRODUCT_CATEGORY = PRODUCT_CATEGORIES[0];

export const SHOE_SIZE_OPTIONS = ['6', '7', '8', '9', '10', '11', '12'] as const;
export const STANDARD_SIZE_OPTIONS = [
  'XXS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'FREE',
] as const;

export function getOrderedSizeOptionsForCategory(
  category?: string
): readonly string[] {
  const normalized = String(category || '').trim().toLowerCase();
  return normalized === 'shoes' || normalized === 'footwear'
    ? SHOE_SIZE_OPTIONS
    : STANDARD_SIZE_OPTIONS;
}

export function sortSizesForCategory(
  category: string | undefined,
  rawSizes: string[] | string
): string[] {
  const tokens = Array.isArray(rawSizes)
    ? rawSizes.map((s) => String(s || '').trim()).filter(Boolean)
    : String(rawSizes || '')
        .split(/[,/|]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const canonical = getOrderedSizeOptionsForCategory(category);
  const canonicalUpperMap = new Map<string, string>();
  canonical.forEach((opt) => canonicalUpperMap.set(opt.toUpperCase(), opt));

  const seenUpper = new Set<string>();
  const matchedCanonicalSet = new Set<string>();
  const extraTokens: string[] = [];

  for (const tok of tokens) {
    const up = tok.toUpperCase();
    if (seenUpper.has(up)) continue;
    seenUpper.add(up);
    if (canonicalUpperMap.has(up)) {
      matchedCanonicalSet.add(canonicalUpperMap.get(up)!);
    } else {
      extraTokens.push(tok);
    }
  }

  const ordered = canonical.filter((opt) => matchedCanonicalSet.has(opt));
  return [...ordered, ...extraTokens];
}

export function formatCanonicalSizeString(
  category: string | undefined,
  sizes: string[]
): string {
  return sortSizesForCategory(category, sizes).join(', ');
}

export const ORDER_EXCHANGE_WINDOW_DAYS = 8;

export function isOrderWithinExchangeWindow(
  createdAt?: string,
  orderDate?: string,
  status?: string,
  nowMs = Date.now()
): { eligible: boolean; daysRemaining: number } {
  if (status === 'Cancelled') {
    return { eligible: false, daysRemaining: 0 };
  }
  const rawTimestamp = String(createdAt || '').trim();
  const parsedCreatedMs = rawTimestamp ? Date.parse(rawTimestamp) : NaN;
  const fallbackDateMs = orderDate ? Date.parse(`${orderDate}T00:00:00`) : NaN;
  const startMs = Number.isFinite(parsedCreatedMs)
    ? parsedCreatedMs
    : Number.isFinite(fallbackDateMs)
      ? fallbackDateMs
      : NaN;
  if (!Number.isFinite(startMs)) {
    return { eligible: false, daysRemaining: 0 };
  }
  const deadlineMs = startMs + ORDER_EXCHANGE_WINDOW_DAYS * 86_400_000;
  const remainingMs = deadlineMs - nowMs;
  if (remainingMs <= 0) {
    return { eligible: false, daysRemaining: 0 };
  }
  return {
    eligible: true,
    daysRemaining: Math.max(1, Math.ceil(remainingMs / 86_400_000)),
  };
}

export const MAX_COMPRESSED_IMAGE_BYTES = 100 * 1024; // Strictly under 100KB (102,400 bytes)
export const TARGET_COMPRESSED_IMAGE_BYTES = 95 * 1024; // ~80KB-95KB target binary size

export function validateImageFileType(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const hasImageExtension = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(
    file.name || ''
  );
  if (!mime.startsWith('image/') && !hasImageExtension) {
    return 'Please select a valid image file (JPG, PNG, or WEBP).';
  }
  return null;
}

export function estimateDataUrlBinaryBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const b64 = dataUrl.slice(commaIdx + 1);
  let padding = 0;
  if (b64.endsWith('==')) padding = 2;
  else if (b64.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function validateEnglishName(
  rawName?: string,
  fieldLabel = 'Customer Name'
): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = String(rawName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (cleaned.length < 2) {
    return {
      valid: false,
      cleaned,
      error: `${fieldLabel} must be at least 2 characters in English.`,
    };
  }
  if (!/^[A-Za-z .'-]+$/.test(cleaned) || !/[A-Za-z]{2,}/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: `${fieldLabel} must be written in English letters only (A-Z, a-z).`,
    };
  }
  return { valid: true, cleaned };
}

export function validateGuestDisplayName(
  rawName?: string,
  fieldLabel = 'Display Name'
): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = String(rawName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (cleaned.length < 2) {
    return {
      valid: false,
      cleaned,
      error: `${fieldLabel} must be at least 2 characters.`,
    };
  }
  if (cleaned.length > 80) {
    return {
      valid: false,
      cleaned: cleaned.slice(0, 80),
      error: `${fieldLabel} must be 80 characters or fewer.`,
    };
  }
  if (!/^[A-Za-z0-9 _.'-]+$/.test(cleaned) || !/[A-Za-z0-9]{2,}/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: `${fieldLabel} can contain English letters, numbers, spaces, underscores, or hyphens.`,
    };
  }
  return { valid: true, cleaned };
}

const GG_GUEST_NAME_POOL = [
  'Guest',
  'Guest',
  'Guest',
  'Aria',
  'Zoya',
  'Maya',
  'Riya',
  'Neha',
  'Aarav',
  'Kabir',
  'Tara',
  'Sana',
  'Dev',
  'Rohan',
];

export function generateRandomGuestName(): string {
  const prefix =
    GG_GUEST_NAME_POOL[Math.floor(Math.random() * GG_GUEST_NAME_POOL.length)] ||
    'Guest';
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}_${digits}`;
}

export function getMaxAdultDobIso(): string {
  const now = new Date();
  const y = now.getFullYear() - 18;
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function validateAdultDateOfBirth(dobRaw?: string): {
  valid: boolean;
  dob: string;
  age: number;
  error?: string;
} {
  const dob = String(dobRaw || '').trim();
  const match = dob.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return {
      valid: false,
      dob: '',
      age: 0,
      error: 'Please enter a valid Date of Birth.',
    };
  }
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const birth = new Date(year, month - 1, day);
  if (
    Number.isNaN(birth.getTime()) ||
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return {
      valid: false,
      dob: '',
      age: 0,
      error: 'Please enter a valid Date of Birth.',
    };
  }

  const today = new Date();
  if (birth > today) {
    return {
      valid: false,
      dob,
      age: 0,
      error: 'Date of Birth cannot be in the future.',
    };
  }

  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }

  if (age < 18) {
    return {
      valid: false,
      dob,
      age,
      error:
        'Applicant must be at least 18 years old to register as a Seller.',
    };
  }

  return { valid: true, dob, age };
}

export function isProductHighlightActive(prod: {
  highlighted?: boolean;
  highlightExpiresAt?: string;
}): boolean {
  if (!prod.highlighted) return false;
  if (!prod.highlightExpiresAt) return true;
  const exp = new Date(prod.highlightExpiresAt).getTime();
  if (Number.isNaN(exp)) return true;
  return exp > Date.now();
}

export function normalizeSupportName(name?: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export interface AsianCountryCode {
  name: string;
  dialCode: string;
  iso: string;
}

export const ASIAN_COUNTRY_CODES: readonly AsianCountryCode[] = [
  { name: 'India', dialCode: '+91', iso: 'IN' },
  { name: 'Bangladesh', dialCode: '+880', iso: 'BD' },
  { name: 'Afghanistan', dialCode: '+93', iso: 'AF' },
  { name: 'Armenia', dialCode: '+374', iso: 'AM' },
  { name: 'Azerbaijan', dialCode: '+994', iso: 'AZ' },
  { name: 'Bahrain', dialCode: '+973', iso: 'BH' },
  { name: 'Bhutan', dialCode: '+975', iso: 'BT' },
  { name: 'Brunei', dialCode: '+673', iso: 'BN' },
  { name: 'Cambodia', dialCode: '+855', iso: 'KH' },
  { name: 'China', dialCode: '+86', iso: 'CN' },
  { name: 'Cyprus', dialCode: '+357', iso: 'CY' },
  { name: 'Georgia', dialCode: '+995', iso: 'GE' },
  { name: 'Hong Kong', dialCode: '+852', iso: 'HK' },
  { name: 'Indonesia', dialCode: '+62', iso: 'ID' },
  { name: 'Iran', dialCode: '+98', iso: 'IR' },
  { name: 'Iraq', dialCode: '+964', iso: 'IQ' },
  { name: 'Israel', dialCode: '+972', iso: 'IL' },
  { name: 'Japan', dialCode: '+81', iso: 'JP' },
  { name: 'Jordan', dialCode: '+962', iso: 'JO' },
  { name: 'Kazakhstan', dialCode: '+7', iso: 'KZ' },
  { name: 'Kuwait', dialCode: '+965', iso: 'KW' },
  { name: 'Kyrgyzstan', dialCode: '+996', iso: 'KG' },
  { name: 'Laos', dialCode: '+856', iso: 'LA' },
  { name: 'Lebanon', dialCode: '+961', iso: 'LB' },
  { name: 'Macau', dialCode: '+853', iso: 'MO' },
  { name: 'Malaysia', dialCode: '+60', iso: 'MY' },
  { name: 'Maldives', dialCode: '+960', iso: 'MV' },
  { name: 'Mongolia', dialCode: '+976', iso: 'MN' },
  { name: 'Myanmar', dialCode: '+95', iso: 'MM' },
  { name: 'Nepal', dialCode: '+977', iso: 'NP' },
  { name: 'North Korea', dialCode: '+850', iso: 'KP' },
  { name: 'Oman', dialCode: '+968', iso: 'OM' },
  { name: 'Pakistan', dialCode: '+92', iso: 'PK' },
  { name: 'Palestine', dialCode: '+970', iso: 'PS' },
  { name: 'Philippines', dialCode: '+63', iso: 'PH' },
  { name: 'Qatar', dialCode: '+974', iso: 'QA' },
  { name: 'Saudi Arabia', dialCode: '+966', iso: 'SA' },
  { name: 'Singapore', dialCode: '+65', iso: 'SG' },
  { name: 'South Korea', dialCode: '+82', iso: 'KR' },
  { name: 'Sri Lanka', dialCode: '+94', iso: 'LK' },
  { name: 'Syria', dialCode: '+963', iso: 'SY' },
  { name: 'Taiwan', dialCode: '+886', iso: 'TW' },
  { name: 'Tajikistan', dialCode: '+992', iso: 'TJ' },
  { name: 'Thailand', dialCode: '+66', iso: 'TH' },
  { name: 'Timor-Leste', dialCode: '+670', iso: 'TL' },
  { name: 'Turkey', dialCode: '+90', iso: 'TR' },
  { name: 'Turkmenistan', dialCode: '+993', iso: 'TM' },
  { name: 'United Arab Emirates', dialCode: '+971', iso: 'AE' },
  { name: 'Uzbekistan', dialCode: '+998', iso: 'UZ' },
  { name: 'Vietnam', dialCode: '+84', iso: 'VN' },
  { name: 'Yemen', dialCode: '+967', iso: 'YE' },
] as const;

const ASIAN_DIAL_CODES_BY_LENGTH = [...ASIAN_COUNTRY_CODES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

export function parseAsianPhoneParts(raw?: string): {
  dialCode: string;
  nationalNumber: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { dialCode: '+91', nationalNumber: '' };
  }
  const normalizedPrefix = trimmed.startsWith('00')
    ? `+${trimmed.slice(2)}`
    : trimmed;
  if (normalizedPrefix.startsWith('+')) {
    const compact = `+${normalizedPrefix.slice(1).replace(/[^\d]/g, '')}`;
    const matched = ASIAN_DIAL_CODES_BY_LENGTH.find((c) =>
      compact.startsWith(c.dialCode)
    );
    if (matched) {
      let national = compact.slice(matched.dialCode.length);
      if (matched.dialCode !== '+91' && national.startsWith('0') && national.length >= 7) {
        national = national.slice(1);
      }
      return {
        dialCode: matched.dialCode,
        nationalNumber: national,
      };
    }
  }
  const rawDigits = trimmed.replace(/[^\d]/g, '');
  if (rawDigits.startsWith('880') && rawDigits.length >= 11) {
    let national = rawDigits.slice(3);
    if (national.startsWith('0') && national.length >= 7) {
      national = national.slice(1);
    }
    return {
      dialCode: '+880',
      nationalNumber: national,
    };
  }
  if (/^01[3-9]\d{8}$/.test(rawDigits)) {
    return {
      dialCode: '+880',
      nationalNumber: rawDigits.slice(1),
    };
  }
  if (rawDigits.startsWith('91') && rawDigits.length === 12) {
    return {
      dialCode: '+91',
      nationalNumber: rawDigits.slice(2),
    };
  }
  return {
    dialCode: '+91',
    nationalNumber: stripPlus91Prefix(trimmed),
  };
}

export function normalizeAsianPhone(
  raw?: string,
  preferredDialCode = '+91'
): {
  valid: boolean;
  formatted: string;
  dialCode: string;
  nationalDigits: string;
  error?: string;
} {
  const trimmed = String(raw || '').trim();
  const baseDialCode =
    ASIAN_COUNTRY_CODES.find((c) => c.dialCode === preferredDialCode)?.dialCode ||
    '+91';

  if (!trimmed) {
    return {
      valid: false,
      formatted: '',
      dialCode: baseDialCode,
      nationalDigits: '',
      error:
        baseDialCode === '+91'
          ? 'Please enter a valid 10-digit Indian mobile number.'
          : 'Please enter a valid mobile number.',
    };
  }

  let activeDialCode = baseDialCode;
  let localPart = trimmed;

  if (trimmed.startsWith('+')) {
    const parsed = parseAsianPhoneParts(trimmed);
    const compactDigits = trimmed.slice(1).replace(/[^\d]/g, '');
    if (`+${compactDigits}`.startsWith(parsed.dialCode)) {
      activeDialCode = parsed.dialCode;
      localPart = parsed.nationalNumber;
    }
  }

  if (activeDialCode === '+91') {
    const indCheck = normalizeIndianPhone(localPart);
    return {
      valid: indCheck.valid,
      formatted: indCheck.formatted,
      dialCode: '+91',
      nationalDigits: indCheck.digits10,
      error: indCheck.error,
    };
  }

  const dialDigits = activeDialCode.replace(/[^\d]/g, '');
  let digits = localPart.replace(/[^\d]/g, '');

  if (
    digits.startsWith(dialDigits) &&
    digits.length >= dialDigits.length + 6
  ) {
    digits = digits.slice(dialDigits.length);
  }
  if (digits.startsWith('0') && digits.length >= 7) {
    digits = digits.slice(1);
  }

  if (digits.length < 6 || digits.length > 13) {
    return {
      valid: false,
      formatted: '',
      dialCode: activeDialCode,
      nationalDigits: digits,
      error: `Please enter a valid mobile number for ${activeDialCode} (6 to 13 digits).`,
    };
  }

  return {
    valid: true,
    formatted: `${activeDialCode}${digits}`,
    dialCode: activeDialCode,
    nationalDigits: digits,
  };
}

export function normalizeIndianPhone(raw?: string): {
  valid: boolean;
  formatted: string;
  digits10: string;
  error?: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      formatted: '',
      digits10: '',
      error: 'Please enter a 10-digit Indian mobile number.',
    };
  }

  let digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length !== 10 || !/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      formatted: '',
      digits10: digits,
      error:
        'Please enter a valid 10-digit Indian mobile number (with or without +91).',
    };
  }

  return {
    valid: true,
    formatted: `+91${digits}`,
    digits10: digits,
  };
}

export function formatPhoneWithPlus91(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+') && !trimmed.startsWith('+91')) {
    const asian = normalizeAsianPhone(trimmed);
    if (asian.valid) return asian.formatted;
    return trimmed;
  }
  const parsed = normalizeIndianPhone(trimmed);
  if (parsed.valid) return parsed.formatted;
  return trimmed;
}

export function stripPlus91Prefix(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (trimmed.startsWith('+91')) {
    return trimmed.slice(3).trim();
  }
  return trimmed;
}

export async function downloadImageAsset(
  src: string,
  filenameBase: string
): Promise<void> {
  if (!src) return;
  const safeBase =
    filenameBase.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') ||
    'product_image';

  const triggerDownload = (href: string, ext: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = `${safeBase}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (src.startsWith('data:')) {
    const mimeMatch = src.match(/^data:image\/([a-zA-Z0-9+.-]+);/i);
    const rawExt = (mimeMatch?.[1] || 'jpg').toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt.replace('+xml', '');
    triggerDownload(src, ext);
    return;
  }

  const res = await fetch(src);
  if (!res.ok) throw new Error('Could not download product image.');
  const blob = await res.blob();
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const objectUrl = URL.createObjectURL(blob);
  try {
    triggerDownload(objectUrl, ext);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}

export function buildForgotPasswordWhatsAppUrl(
  phone?: string,
  name?: string
): string {
  const cleanPhone = formatPhoneWithPlus91(phone);
  const cleanName = String(name || '').trim();
  const message = [
    'Hello Glamour Galleria Support,',
    'I forgot my customer account password and would like to request a password reset.',
    cleanPhone ? `Registered Phone: ${cleanPhone}` : 'Registered Phone: (Please enter your phone number)',
    cleanName ? `Name: ${cleanName}` : '',
    'Please update my password and share it with me. Thank you!',
  ]
    .filter(Boolean)
    .join('\n');
  return `https://wa.me/${WHATSAPP_SUPPORT_PHONE}?text=${encodeURIComponent(message)}`;
}

export function normalizePhoneDigits(phone?: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function phoneNumbersMatch(a?: string, b?: string): boolean {
  const ta = String(a || '').trim();
  const tb = String(b || '').trim();
  if (ta.startsWith('+') && tb.startsWith('+')) {
    const fa = ta.replace(/[^\d]/g, '');
    const fb = tb.replace(/[^\d]/g, '');
    if (fa.length >= 6 && fb.length >= 6) {
      return fa === fb;
    }
  }
  const na = normalizePhoneDigits(ta);
  const nb = normalizePhoneDigits(tb);
  if (na.length < 6 || nb.length < 6) return false;
  return na === nb;
}

export const DEFAULT_VIEW_PANEL_CONFIG: ViewPanelConfig = {
  advertisement: {
    enabled: true,
    imageDataUrl: '',
    title: '',
    subtitle: '',
    linkUrl: '',
    subscriptionAdMode: false,
    autoCycleSubscriptionAd: false,
  },
  discount: {
    enabled: true,
    sectionTitle: 'Special Discounts & Offers',
    headline: '',
    offers: [],
  },
  shopping: {
    enabled: true,
    sectionTitle: 'Shop Our Collection',
    subtitle: 'Handpicked styles & cosmetics available for quick WhatsApp order',
    includeCatalogProducts: true,
    items: [],
  },
  updatedAt: '',
};

export const DEFAULT_HIGHLIGHT_CONFIG: HighlightConfig = {
  upiId: HIGHLIGHT_UPI_ID,
  placementRule: 'top_featured',
  plans: [
    { id: 'hl-3d', label: '3 Days Spotlight', durationDays: 3, price: 49, enabled: true },
    { id: 'hl-7d', label: '7 Days Featured Boost', durationDays: 7, price: 99, enabled: true },
    { id: 'hl-15d', label: '15 Days Top Choice', durationDays: 15, price: 179, enabled: true },
    { id: 'hl-30d', label: '30 Days Monthly Star', durationDays: 30, price: 299, enabled: true },
  ],
  offerSeats: [
    {
      id: 'seat-festive-7d',
      title: 'Special Offer Seat · 7 Days Top Showcase',
      durationDays: 7,
      price: 59,
      originalPrice: 99,
      totalSeats: 10,
      badgeText: 'Limited Offer Seat',
      enabled: true,
    },
    {
      id: 'seat-prime-14d',
      title: 'VIP Offer Seat · 14 Days Storefront Pin',
      durationDays: 14,
      price: 119,
      originalPrice: 199,
      totalSeats: 5,
      badgeText: 'VIP Offer',
      enabled: true,
    },
  ],
  updatedAt: '',
};

export const DEFAULT_ADMIN_PAYMENT_SETTINGS: AdminPaymentSettings = {
  upiId: DEFAULT_ADMIN_UPI_ID,
  upiNumber: '',
  bankAccountName: '',
  bankName: '',
  bankAccountNo: '',
  bankIfscBranch: '',
  qrDataUrl: '',
  updatedAt: '',
};

export const DEFAULT_INR_TO_BDT_RATE = 1.45;

export const DEFAULT_BANGLADESH_CONFIG: BangladeshConfig = {
  enabled: true,
  inrToBdtRate: DEFAULT_INR_TO_BDT_RATE,
  whatsappNumber: WHATSAPP_SUPPORT_PHONE,
  updatedAt: '',
};

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'Glamour Galleria',
  tagline: 'Your Style, Our Priority',
  logoDataUrl: '',
  backgroundImageDataUrl: '',
  address: '',
  mobile: '',
  whatsapp: '',
  gstin: '',
  currencySymbol: '₹',
  currencyCode: 'INR',
  invoicePrefix: 'GG-',
  upiId: DEFAULT_ADMIN_UPI_ID,
  upiNumber: '',
  bankAccountName: '',
  bankName: '',
  bankAccountNo: '',
  bankIfscBranch: '',
  paymentQrDataUrl: '',
  invoiceFooterNote:
    'Every piece is chosen with love to make you feel confident and beautiful. We truly appreciate your trust and support. If you have any question about your order, just message us anytime.',
  socialTagLine: 'Loved your order? Tag us @glamour.galleria.in and share your look with us!',
  lowStockThreshold: 5,
  viewPanel: DEFAULT_VIEW_PANEL_CONFIG,
  highlightConfig: DEFAULT_HIGHLIGHT_CONFIG,
  bangladeshConfig: DEFAULT_BANGLADESH_CONFIG,
  sellerHubEnabled: true,
  adminPanelControl: normalizeAdminPanelControl(),
  googleSheetsWebhookUrl: '',
};

export function mergeAdminPaymentSettings(
  raw?: Partial<AdminPaymentSettings> | null,
  fallbackSettings?: Partial<BusinessSettings> | null
): AdminPaymentSettings {
  const upi =
    String(
      raw?.upiId ||
        fallbackSettings?.upiId ||
        fallbackSettings?.highlightConfig?.upiId ||
        DEFAULT_ADMIN_UPI_ID
    ).trim() || DEFAULT_ADMIN_UPI_ID;

  return {
    upiId: upi,
    upiNumber: String(raw?.upiNumber ?? fallbackSettings?.upiNumber ?? '').trim(),
    bankAccountName: String(
      raw?.bankAccountName ?? fallbackSettings?.bankAccountName ?? ''
    ).trim(),
    bankName: String(raw?.bankName ?? fallbackSettings?.bankName ?? '').trim(),
    bankAccountNo: String(
      raw?.bankAccountNo ?? fallbackSettings?.bankAccountNo ?? ''
    ).trim(),
    bankIfscBranch: String(
      raw?.bankIfscBranch ?? fallbackSettings?.bankIfscBranch ?? ''
    ).trim(),
    qrDataUrl: String(
      raw?.qrDataUrl ?? fallbackSettings?.paymentQrDataUrl ?? ''
    ).trim(),
    updatedAt: String(raw?.updatedAt || ''),
  };
}

export interface EffectivePaymentDetails {
  source: 'product' | 'seller' | 'admin';
  recipientType: 'admin' | 'seller';
  recipientName: string;
  sellerId?: string;
  upiId: string;
  upiNumber: string;
  bankAccountName: string;
  bankName: string;
  bankAccountNo: string;
  bankIfscBranch: string;
  qrDataUrl: string;
}

export function buildUpiDeepLink(
  upiId: string,
  payeeName: string,
  amount: number
): string {
  const cleanUpi = String(upiId || '').trim();
  if (!cleanUpi) return '';
  const pn = encodeURIComponent(payeeName || 'Glamour Galleria');
  const am = Number.isFinite(amount) && amount > 0 ? amount.toFixed(2) : '0.00';
  return `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${pn}&am=${am}&cu=INR`;
}

export function resolveEffectivePaymentDetails(params: {
  product?: Partial<Product> | null;
  sellerProfile?: SellerPublicPaymentProfile | null;
  adminPaymentSettings?: Partial<AdminPaymentSettings> | null;
  settings?: Partial<BusinessSettings> | null;
}): EffectivePaymentDetails {
  const adminMerged = mergeAdminPaymentSettings(
    params.adminPaymentSettings,
    params.settings
  );

  const prod = params.product;
  const pUpi = String(prod?.sellerPaymentUpiId || '').trim();
  const pHolder = String(prod?.sellerPaymentBankAccountName || '').trim();
  const pBank = String(prod?.sellerPaymentBankName || '').trim();
  const pAcc = String(prod?.sellerPaymentBankAccountNo || '').trim();
  const pIfsc = String(prod?.sellerPaymentBankIfscBranch || '').trim();
  const pQr = String(prod?.sellerPaymentQrDataUrl || '').trim();

  if (pUpi || pHolder || pBank || pAcc || pIfsc || pQr) {
    return {
      source: 'product',
      recipientType: 'seller',
      recipientName: prod?.sellerName || 'Seller Product Payment',
      sellerId: prod?.sellerId,
      upiId: pUpi,
      upiNumber: '',
      bankAccountName: pHolder,
      bankName: pBank,
      bankAccountNo: pAcc,
      bankIfscBranch: pIfsc,
      qrDataUrl: pQr,
    };
  }

  const sp = params.sellerProfile;
  if (sp) {
    const sUpi = String(sp.upiId || '').trim();
    const sHolder = String(sp.bankAccountName || '').trim();
    const sBank = String(sp.bankName || '').trim();
    const sAcc = String(sp.bankAccountNo || '').trim();
    const sIfsc = String(sp.bankIfscBranch || '').trim();
    const sQr = String(sp.qrDataUrl || '').trim();
    if (sUpi || sHolder || sBank || sAcc || sIfsc || sQr) {
      return {
        source: 'seller',
        recipientType: 'seller',
        recipientName: sp.sellerName || prod?.sellerName || 'Seller Account',
        sellerId: sp.sellerId || prod?.sellerId,
        upiId: sUpi,
        upiNumber: '',
        bankAccountName: sHolder,
        bankName: sBank,
        bankAccountNo: sAcc,
        bankIfscBranch: sIfsc,
        qrDataUrl: sQr,
      };
    }
  }

  return {
    source: 'admin',
    recipientType: 'admin',
    recipientName:
      String(params.settings?.businessName || 'Glamour Galleria').trim() ||
      'Glamour Galleria',
    upiId: adminMerged.upiId || DEFAULT_ADMIN_UPI_ID,
    upiNumber: adminMerged.upiNumber || '',
    bankAccountName: adminMerged.bankAccountName || '',
    bankName: adminMerged.bankName || '',
    bankAccountNo: adminMerged.bankAccountNo || '',
    bankIfscBranch: adminMerged.bankIfscBranch || '',
    qrDataUrl: adminMerged.qrDataUrl || '',
  };
}

export function mergeBusinessSettings(
  raw?: Partial<BusinessSettings> | null
): BusinessSettings {
  const rawVp = raw?.viewPanel;
  const rawHc = raw?.highlightConfig;
  const resolvedUpi =
    String(raw?.upiId || DEFAULT_ADMIN_UPI_ID).trim() || DEFAULT_ADMIN_UPI_ID;
  const resolvedHighlightUpi =
    String(rawHc?.upiId || raw?.upiId || DEFAULT_HIGHLIGHT_CONFIG.upiId).trim() ||
    DEFAULT_ADMIN_UPI_ID;

  return {
    ...DEFAULT_SETTINGS,
    ...(raw || {}),
    upiId: resolvedUpi,
    viewPanel: {
      advertisement: {
        ...DEFAULT_VIEW_PANEL_CONFIG.advertisement,
        ...(rawVp?.advertisement || {}),
        enabled: rawVp?.advertisement?.enabled !== false,
        subscriptionAdMode: Boolean(rawVp?.advertisement?.subscriptionAdMode),
        autoCycleSubscriptionAd:
          !rawVp?.advertisement?.subscriptionAdMode &&
          Boolean(rawVp?.advertisement?.autoCycleSubscriptionAd),
      },
      discount: {
        ...DEFAULT_VIEW_PANEL_CONFIG.discount,
        ...(rawVp?.discount || {}),
        enabled: rawVp?.discount?.enabled !== false,
        offers: Array.isArray(rawVp?.discount?.offers)
          ? rawVp.discount.offers
          : DEFAULT_VIEW_PANEL_CONFIG.discount.offers,
      },
      shopping: {
        ...DEFAULT_VIEW_PANEL_CONFIG.shopping,
        ...(rawVp?.shopping || {}),
        enabled: rawVp?.shopping?.enabled !== false,
        includeCatalogProducts: rawVp?.shopping?.includeCatalogProducts !== false,
        items: Array.isArray(rawVp?.shopping?.items)
          ? rawVp.shopping.items
          : DEFAULT_VIEW_PANEL_CONFIG.shopping.items,
      },
      updatedAt: rawVp?.updatedAt || '',
    },
    highlightConfig: {
      upiId: resolvedHighlightUpi,
      placementRule:
        rawHc?.placementRule === 'priority_category' ||
        rawHc?.placementRule === 'featured_badge_only'
          ? rawHc.placementRule
          : 'top_featured',
      plans: Array.isArray(rawHc?.plans)
        ? rawHc.plans
        : DEFAULT_HIGHLIGHT_CONFIG.plans,
      offerSeats: Array.isArray(rawHc?.offerSeats)
        ? rawHc.offerSeats
        : DEFAULT_HIGHLIGHT_CONFIG.offerSeats,
      updatedAt: rawHc?.updatedAt || '',
    },
    bangladeshConfig: {
      enabled: raw?.bangladeshConfig?.enabled !== false,
      inrToBdtRate:
        Number.isFinite(Number(raw?.bangladeshConfig?.inrToBdtRate)) &&
        Number(raw?.bangladeshConfig?.inrToBdtRate) > 0
          ? Number(Number(raw?.bangladeshConfig?.inrToBdtRate).toFixed(4))
          : DEFAULT_BANGLADESH_CONFIG.inrToBdtRate,
      whatsappNumber:
        String(
          raw?.bangladeshConfig?.whatsappNumber ||
            raw?.whatsapp ||
            DEFAULT_BANGLADESH_CONFIG.whatsappNumber
        )
          .replace(/[^\d]/g, '') || DEFAULT_BANGLADESH_CONFIG.whatsappNumber,
      updatedAt: String(raw?.bangladeshConfig?.updatedAt || ''),
    },
    sellerHubEnabled: raw?.sellerHubEnabled !== false,
    adminPanelControl: normalizeAdminPanelControl(raw?.adminPanelControl),
    googleSheetsWebhookUrl: String(raw?.googleSheetsWebhookUrl || '').trim(),
  };
}

export function createEmptyWorkspace(): WorkspaceData {
  return {
    settings: { ...DEFAULT_SETTINGS },
    paymentSettings: { ...DEFAULT_ADMIN_PAYMENT_SETTINGS },
    clients: [],
    products: [],
    invoices: [],
    payments: [],
    expenses: [],
    orders: [],
    sellerApplications: [],
    supportChats: [],
    highlightRequests: [],
    boostRequests: [],
    subscriptions: [],
    siteAnalyticsDaily: [],
    productViewStats: [],
  };
}

export const SUBSCRIPTION_PLAN_PRICE = 99;
export const SUBSCRIPTION_DURATION_DAYS = 28;

export function resolveSubscriptionExpiresAtMs(
  sub?: Pick<DeliverySubscription, 'approvedAt' | 'expiresAt' | 'durationDays'> | null
): number | null {
  if (!sub) return null;
  if (sub.expiresAt) {
    const parsed = new Date(sub.expiresAt).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (sub.approvedAt) {
    const approvedMs = new Date(sub.approvedAt).getTime();
    if (!Number.isNaN(approvedMs)) {
      const days = Math.max(1, Number(sub.durationDays) || SUBSCRIPTION_DURATION_DAYS);
      return approvedMs + days * 86_400_000;
    }
  }
  return null;
}

export function resolveSubscriptionEffectiveStatus(
  sub?: DeliverySubscription | null,
  nowMs = Date.now()
): SubscriptionStatus | null {
  if (!sub) return null;
  if (sub.status === 'active') {
    const expMs = resolveSubscriptionExpiresAtMs(sub);
    if (expMs !== null && nowMs >= expMs) {
      return 'expired';
    }
    return 'active';
  }
  return sub.status;
}

export function getSubscriptionRemainingDays(
  sub?: DeliverySubscription | null,
  nowMs = Date.now()
): number {
  if (!sub) return 0;
  if (resolveSubscriptionEffectiveStatus(sub, nowMs) !== 'active') return 0;
  const expMs = resolveSubscriptionExpiresAtMs(sub);
  if (expMs === null) return 0;
  const remainingMs = Math.max(0, expMs - nowMs);
  return Math.max(0, Math.floor(remainingMs / 86_400_000));
}

export function pickPrimaryCustomerSubscription(
  subscriptions: DeliverySubscription[],
  nowMs = Date.now()
): DeliverySubscription | null {
  if (!Array.isArray(subscriptions) || subscriptions.length === 0) return null;
  const sorted = [...subscriptions].sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
  const active = sorted.find(
    (s) => resolveSubscriptionEffectiveStatus(s, nowMs) === 'active'
  );
  if (active) return active;
  const pending = sorted.find(
    (s) => resolveSubscriptionEffectiveStatus(s, nowMs) === 'pending'
  );
  if (pending) return pending;
  return sorted[0] || null;
}

export function hasActiveDeliverySubscription(
  subscriptions: DeliverySubscription[],
  userId?: string | null,
  nowMs = Date.now()
): boolean {
  if (!Array.isArray(subscriptions) || subscriptions.length === 0) return false;
  return subscriptions.some((s) => {
    if (userId && s.userId !== userId) return false;
    return resolveSubscriptionEffectiveStatus(s, nowMs) === 'active';
  });
}

export function getCustomerReferralCode(client: {
  id: string;
  mobile?: string;
  referralCode?: string;
}): string {
  if (client.referralCode && client.referralCode.trim()) {
    return client.referralCode.trim().toUpperCase();
  }
  const phoneDigits = normalizePhoneDigits(client.mobile);
  const phoneTail = phoneDigits ? phoneDigits.slice(-4) : '0000';
  const idClean = client.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const idTail = idClean.slice(-4) || 'GLAM';
  return `GG${phoneTail}${idTail}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayAnalyticsDateParts(now = new Date()): {
  dateKey: string;
  docId: string;
  isoDate: string;
} {
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return {
    dateKey: `${dd}/${mm}/${yyyy}`,
    docId: `${dd}-${mm}-${yyyy}`,
    isoDate: `${yyyy}-${mm}-${dd}`,
  };
}

export function parseAnalyticsDateToIso(
  dateKey?: string,
  isoDate?: string,
  fallbackId?: string
): string {
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) {
    return isoDate.trim();
  }
  const source = String(dateKey || fallbackId || '').trim();
  const dmy = source.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }
  return '';
}

export function addDaysIsoDate(baseIsoDate: string, days: number): string {
  const parsed = baseIsoDate ? new Date(`${baseIsoDate}T00:00:00`) : new Date();
  const base = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${symbol} ${formatted}`;
}

export function generateNextInvoiceNumber(invoices: Invoice[], prefix = 'GG-'): string {
  let maxNum = 0;
  for (const inv of invoices) {
    const match = inv.invoiceNumber.match(/(\d+)\s*$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `${prefix}${String(next).padStart(3, '0')}`;
}

function getRandomInt(maxExclusive: number): number {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function generateProductNumber(
  existingNumbers?: Iterable<string | undefined>
): string {
  const used = new Set<string>();
  if (existingNumbers) {
    for (const num of existingNumbers) {
      const clean = String(num || '').trim().toUpperCase();
      if (clean) used.add(clean);
    }
  }

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 25; attempt += 1) {
    let prefixDigits = '';
    for (let i = 0; i < 4; i += 1) {
      prefixDigits += String(getRandomInt(10));
    }
    const letter = letters[getRandomInt(letters.length)];
    let suffixDigits = '';
    for (let i = 0; i < 7; i += 1) {
      suffixDigits += String(getRandomInt(10));
    }
    const candidate = `SPDA${prefixDigits}${letter}${suffixDigits}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }

  const fallbackTail = String(Date.now()).slice(-7).padStart(7, '0');
  return `SPDA${String(getRandomInt(10000)).padStart(4, '0')}${letters[getRandomInt(letters.length)]}${fallbackTail}`;
}

export function computeLineItem(
  item: Omit<InvoiceLineItem, 'lineTotal' | 'lineCost' | 'lineProfit'>
): InvoiceLineItem {
  const qty = Math.max(1, Number(item.quantity) || 1);
  const purchase = Math.max(0, Number(item.purchasePrice) || 0);
  const selling = Math.max(0, Number(item.sellingPrice) || 0);
  const original = item.originalPrice !== undefined ? Math.max(0, Number(item.originalPrice) || 0) : undefined;
  const lineTotal = Number((qty * selling).toFixed(2));
  const lineCost = Number((qty * purchase).toFixed(2));
  return {
    ...item,
    quantity: qty,
    originalPrice: original,
    purchasePrice: purchase,
    sellingPrice: selling,
    lineTotal,
    lineCost,
    lineProfit: Number((lineTotal - lineCost).toFixed(2)),
  };
}

export function computeInvoiceTotals(params: {
  items: InvoiceLineItem[];
  discount: number;
  gstPercent?: number;
  deliveryCharge: number;
  paidAmount: number;
}) {
  const subtotal = Number(
    params.items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2)
  );
  const totalPurchaseCost = Number(
    params.items.reduce((s, i) => s + i.lineCost, 0).toFixed(2)
  );
  const discount = Math.max(0, Number(params.discount) || 0);
  const gstPercent = Math.max(0, Number(params.gstPercent) || 0);
  const taxable = Math.max(0, subtotal - discount);
  const gstAmount = Number(((taxable * gstPercent) / 100).toFixed(2));
  const deliveryCharge = Math.max(0, Number(params.deliveryCharge) || 0);
  const totalAmount = Number((taxable + gstAmount + deliveryCharge).toFixed(2));
  const paidAmount = Number(
    Math.min(totalAmount, Math.max(0, Number(params.paidAmount) || 0)).toFixed(2)
  );
  const dueAmount = Number(Math.max(0, totalAmount - paidAmount).toFixed(2));
  const profitAmount = Number((taxable - totalPurchaseCost).toFixed(2));
  return {
    subtotal,
    totalPurchaseCost,
    discount,
    gstPercent,
    gstAmount,
    deliveryCharge,
    totalAmount,
    paidAmount,
    dueAmount,
    profitAmount,
  };
}

export function suggestTrackingUrl(courierName: string): string {
  const c = (courierName || '').toLowerCase();
  if (c.includes('xpress')) return 'https://www.xpressbees.com/shipment/tracking';
  if (c.includes('delhivery')) return 'https://www.delhivery.com/tracking';
  if (c.includes('blue')) return 'https://www.bluedart.com/tracking';
  if (c.includes('dtdc')) return 'https://www.dtdc.in/tracking.asp';
  if (c.includes('ekart')) return 'https://ekartlogistics.com/track';
  if (c.includes('india post') || c.includes('speed post'))
    return 'https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx';
  if (c.includes('shadowfax')) return 'https://tracker.shadowfax.in/';
  return '';
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return dateStr;
  return `${match[3]} / ${match[2]} / ${match[1].slice(2)}`;
}

export function buildWhatsAppInvoiceUrl(
  invoice: Invoice,
  settings: BusinessSettings
): { url: string; message: string } {
  const sym = settings.currencySymbol || '₹';
  const itemLines = invoice.items
    .map(
      (i, idx) =>
        `${idx + 1}. ${i.productName}${i.size ? ` (${i.size})` : ''} x ${i.quantity} = ${formatCurrency(i.lineTotal, sym)}`
    )
    .join('\n');

  const message = [
    `*${settings.businessName || 'Glamour Galleria'}*`,
    settings.tagline ? `_${settings.tagline}_` : '',
    `Invoice No: *${invoice.invoiceNumber}*`,
    `Order Date: ${invoice.invoiceDate}`,
    invoice.deliveryDate ? `Delivery Date: ${invoice.deliveryDate}` : '',
    `Customer: ${invoice.customerName}`,
    '',
    '*Order Items:*',
    itemLines,
    '',
    `Subtotal: ${formatCurrency(invoice.subtotal, sym)}`,
    invoice.discount > 0 ? `Discount: -${formatCurrency(invoice.discount, sym)}` : '',
    invoice.gstAmount && invoice.gstAmount > 0
      ? `GST (${invoice.gstPercent || 0}%): ${formatCurrency(invoice.gstAmount, sym)}`
      : '',
    invoice.deliveryCharge > 0
      ? `Delivery Charge: ${formatCurrency(invoice.deliveryCharge, sym)}`
      : '',
    `*Grand Total: ${formatCurrency(invoice.totalAmount, sym)}*`,
    `Paid: ${formatCurrency(invoice.paidAmount, sym)}`,
    invoice.dueAmount > 0 ? `*Due Amount: ${formatCurrency(invoice.dueAmount, sym)}*` : 'Status: Paid in Full',
    invoice.courierName || invoice.trackingNumber
      ? `\nDelivery: ${invoice.courierName || 'Courier'}${invoice.trackingNumber ? ` (AWB: ${invoice.trackingNumber})` : ''} · ${invoice.deliveryStatus}`
      : '',
    invoice.trackingUrl ? `Track: ${invoice.trackingUrl}` : '',
    '',
    settings.invoiceFooterNote || 'Thank you for shopping with us!',
  ]
    .filter(Boolean)
    .join('\n');

  const rawPhone = (invoice.customerWhatsapp || invoice.customerMobile || '').replace(/[^\d]/g, '');
  const phoneWithCountry =
    rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;

  const url = phoneWithCountry
    ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { url, message };
}

export async function exportInvoiceElementToPdf(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#12100E',
    logging: false,
  });

  const imgData = canvas.toDataURL('image/png', 1.0);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgProps = pdf.getImageProperties(imgData);
  const renderHeight = (imgProps.height * pageWidth) / imgProps.width;

  if (renderHeight <= pageHeight + 2) {
    const targetH = Math.min(renderHeight, pageHeight);
    pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, targetH, undefined, 'FAST');
  } else {
    let remaining = renderHeight;
    let position = 0;
    while (remaining > 0) {
      pdf.addImage(imgData, 'PNG', 0, position, pageWidth, renderHeight, undefined, 'FAST');
      remaining -= pageHeight;
      if (remaining > 1.5) {
        pdf.addPage();
        position -= pageHeight;
      } else {
        break;
      }
    }
  }

  pdf.save(filename);
}

export function resizeImageFileToDataUrl(
  file: File,
  maxSize = 1000,
  options: {
    quality?: number;
    preserveTransparency?: boolean;
    maxDataUrlLength?: number;
    maxCompressedBytes?: number;
    maxFileBytes?: number | false;
  } = {}
): Promise<string> {
  const {
    quality = 0.86,
    preserveTransparency = false,
    maxDataUrlLength = 132_000, // ~98KB binary base64 envelope
    maxCompressedBytes = TARGET_COMPRESSED_IMAGE_BYTES,
  } = options;

  return new Promise((resolve, reject) => {
    const typeErr = validateImageFileType(file);
    if (typeErr) {
      reject(new Error(typeErr));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const renderAt = (targetMax: number, q: number, mime: string): string => {
          const canvas = document.createElement('canvas');
          let w = img.width || targetMax;
          let h = img.height || targetMax;
          if (w > targetMax || h > targetMax) {
            if (w > h) {
              h = Math.max(1, Math.round((h * targetMax) / w));
              w = targetMax;
            } else {
              w = Math.max(1, Math.round((w * targetMax) / h));
              h = targetMax;
            }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return String(reader.result);
          if (mime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL(mime, q);
        };

        const prefersAlpha =
          preserveTransparency &&
          (file.type === 'image/png' ||
            file.type === 'image/webp' ||
            file.type === 'image/svg+xml');
        const primaryMime = prefersAlpha ? 'image/webp' : 'image/jpeg';

        // Clamp effective limits strictly under 100KB (102,400 bytes)
        const effectiveByteLimit = Math.min(
          maxCompressedBytes,
          MAX_COMPRESSED_IMAGE_BYTES - 1024
        );
        const effectiveCharLimit = Math.min(
          maxDataUrlLength,
          Math.floor((effectiveByteLimit * 4) / 3) + 64
        );

        const fitsBudget = (url: string) =>
          estimateDataUrlBinaryBytes(url) <= effectiveByteLimit &&
          url.length <= effectiveCharLimit;

        let currentMax = Math.max(240, maxSize);
        let currentQuality = Math.min(0.9, Math.max(0.5, quality));
        let activeMime = primaryMime;
        let output = renderAt(currentMax, currentQuality, activeMime);

        // Fallback if browser does not support WebP encoding
        if (prefersAlpha && !output.startsWith('data:image/webp')) {
          activeMime = 'image/jpeg';
          output = renderAt(currentMax, currentQuality, activeMime);
        }

        // First step down quality smoothly to preserve crisp dimensions
        const qualitySteps = [0.78, 0.68, 0.58, 0.48, 0.38];
        for (const qStep of qualitySteps) {
          if (fitsBudget(output)) break;
          if (qStep < currentQuality) {
            currentQuality = qStep;
            output = renderAt(currentMax, currentQuality, activeMime);
          }
        }

        // If still over budget (or alpha WebP is heavy), scale down dimensions step by step
        let dimAttempts = 0;
        while (!fitsBudget(output) && dimAttempts < 6) {
          dimAttempts += 1;
          currentMax = Math.max(280, Math.round(currentMax * 0.78));
          if (activeMime !== 'image/jpeg' && dimAttempts >= 2) {
            activeMime = 'image/jpeg';
          }
          currentQuality = Math.max(0.32, currentQuality - 0.05);
          output = renderAt(currentMax, currentQuality, activeMime);
        }

        resolve(output);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const ORDER_TRACKING_STEPS: OrderTrackingStatus[] = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const ALL_ORDER_TRACKING_STATUSES: OrderTrackingStatus[] = [
  ...ORDER_TRACKING_STEPS,
  'Cancelled',
];

export function todayDDMMYYYY(now = new Date()): string {
  return getTodayAnalyticsDateParts(now).dateKey;
}

export function formatDateDDMMYYYY(raw?: string | Date | null): string {
  if (!raw) return '';
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? '' : getTodayAnalyticsDateParts(raw).dateKey;
  }
  const clean = String(raw).trim();
  if (!clean) return '';
  const dmyExact = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmyExact) return clean;
  const dmyDash = clean.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dmyDash) return `${dmyDash[1]}/${dmyDash[2]}/${dmyDash[3]}`;
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    return getTodayAnalyticsDateParts(parsed).dateKey;
  }
  return clean;
}

export function isValidDDMMYYYY(raw?: string | null): boolean {
  const clean = String(raw || '').trim();
  const m = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 2000 || yyyy > 2100) {
    return false;
  }
  const dt = new Date(yyyy, mm - 1, dd);
  return (
    dt.getFullYear() === yyyy &&
    dt.getMonth() === mm - 1 &&
    dt.getDate() === dd
  );
}

export function resolveOrderTrackingStatus(
  order?: Pick<CustomerOrder, 'status' | 'trackingStatus'> | null
): OrderTrackingStatus {
  if (!order) return 'Placed';
  if (
    order.trackingStatus &&
    ALL_ORDER_TRACKING_STATUSES.includes(order.trackingStatus)
  ) {
    return order.trackingStatus;
  }
  if (order.status === 'Cancelled') return 'Cancelled';
  if (order.status === 'Confirmed') return 'Confirmed';
  return 'Placed';
}

export function dataUrlToFile(dataUrl: string, fileName: string): File {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1] || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mime });
}

export function formatGgHandle(
  raw?: string | null,
  fallbackName?: string,
  fallbackId?: string
): string {
  let base = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');

  if (base.endsWith('.gg')) {
    base = base.slice(0, -3);
  } else if (base.endsWith('.top')) {
    base = base.slice(0, -4);
  }

  let slug = base
    .replace(/[^a-z0-9._]+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .replace(/_{2,}/g, '_')
    .slice(0, 32);

  if (!slug || slug.length < 2) {
    const fromName = String(fallbackName || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18);
    const idSuffix = String(fallbackId || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(-4);
    slug = [fromName || 'gg_user', idSuffix].filter(Boolean).join('_');
  }

  return `@${slug}.gg`;
}

export function deriveDefaultGgHandle(customer?: {
  id?: string;
  name?: string;
  ggHandle?: string;
} | null): string {
  if (!customer) return '@gg_user.gg';
  if (customer.ggHandle && String(customer.ggHandle).trim()) {
    return formatGgHandle(customer.ggHandle, customer.name, customer.id);
  }
  const cleanName = String(customer.name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  const idTail = String(customer.id || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(-4);
  const slug = cleanName
    ? idTail && cleanName.length < 5
      ? `${cleanName}_${idTail}`
      : cleanName
    : `gg_user_${idTail || '01'}`;
  return `@${slug}.gg`;
}


