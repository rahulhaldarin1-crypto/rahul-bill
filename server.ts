import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleFetchProduct } from './api/fetch-product.ts';
import { handleGeo, handleSheetsSync } from './api/tools.ts';
import { handleAssistantChat, handleDetectCategory, handleVisualSearch } from './api/ai.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'glamour-galleria-db.json');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
const DIST_DIR = path.resolve(__dirname, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');

interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

interface StoredLineItem {
  id: string;
  productId?: string;
  productName: string;
  size?: string;
  color?: string;
  quantity: number;
  originalPrice?: number;
  purchasePrice: number;
  sellingPrice: number;
  lineTotal: number;
  lineCost: number;
  lineProfit: number;
}

interface StoredInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  deliveryDate?: string;
  orderVia?: string;
  clientId: string;
  customerName: string;
  customerMobile: string;
  customerWhatsapp: string;
  customerAddress: string;
  customerCityStatePin: string;
  items: StoredLineItem[];
  subtotal: number;
  discount: number;
  gstPercent?: number;
  gstAmount?: number;
  deliveryCharge: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  totalPurchaseCost: number;
  profitAmount: number;
  paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer';
  courierName: string;
  trackingNumber: string;
  trackingUrl?: string;
  deliveryStatus: 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Returned';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredWorkspace {
  settings: {
    businessName: string;
    tagline: string;
    logoDataUrl: string;
    address: string;
    mobile: string;
    whatsapp: string;
    gstin: string;
    currencySymbol: string;
    currencyCode: string;
    invoicePrefix: string;
    upiId: string;
    upiNumber?: string;
    bankAccountName?: string;
    bankAccountNo?: string;
    bankIfscBranch?: string;
    invoiceFooterNote: string;
    socialTagLine?: string;
    lowStockThreshold: number;
  };
  clients: Array<Record<string, unknown>>;
  products: Array<Record<string, unknown> & { id: string; stockQty?: number }>;
  invoices: StoredInvoice[];
  payments: Array<Record<string, unknown> & { id: string; invoiceId: string; amountPaid: number }>;
  expenses: Array<Record<string, unknown> & { id: string }>;
}

interface DatabaseSchema {
  users: StoredUser[];
  workspaces: Record<string, StoredWorkspace>;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createDefaultWorkspace(): StoredWorkspace {
  return {
    settings: {
      businessName: 'Glamour Galleria',
      tagline: 'Your Style, Our Priority',
      logoDataUrl: '',
      address: '',
      mobile: '',
      whatsapp: '',
      gstin: '',
      currencySymbol: '₹',
      currencyCode: 'INR',
      invoicePrefix: 'GG-',
      upiId: '',
      upiNumber: '',
      bankAccountName: '',
      bankAccountNo: '',
      bankIfscBranch: '',
      invoiceFooterNote:
        'Every piece is chosen with love to make you feel confident and beautiful. We truly appreciate your trust and support. If you have any question about your order, just message us anytime.',
      socialTagLine: 'Loved your order? Tag us @glamour.galleria.in and share your look with us!',
      lowStockThreshold: 5,
    },
    clients: [],
    products: [],
    invoices: [],
    payments: [],
    expenses: [],
  };
}

function loadDatabase(): DatabaseSchema {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial: DatabaseSchema = { users: [], workspaces: {} };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      workspaces: parsed.workspaces && typeof parsed.workspaces === 'object' ? parsed.workspaces : {},
    };
  } catch {
    return { users: [], workspaces: {} };
  }
}

let dbState: DatabaseSchema = loadDatabase();
let writeChain: Promise<void> = Promise.resolve();

function persistDatabase(): Promise<void> {
  const snapshot = JSON.stringify(dbState, null, 2);
  writeChain = writeChain
    .catch(() => undefined)
    .then(async () => {
      try {
        ensureDataDir();
        const tmp = `${DB_FILE}.${Date.now()}.tmp`;
        await fs.promises.writeFile(tmp, snapshot, 'utf8');
        await fs.promises.rename(tmp, DB_FILE);
      } catch (err) {
        console.error('Database write warning:', err);
      }
    });
  return writeChain;
}

function getOrCreateWorkspace(userId: string): StoredWorkspace {
  if (!dbState.workspaces[userId]) {
    dbState.workspaces[userId] = createDefaultWorkspace();
  }
  return dbState.workspaces[userId];
}

function getActiveWorkspaceKey(): string {
  const existingKeys = Object.keys(dbState.workspaces || {});
  if (existingKeys.length > 0) {
    return existingKeys[0];
  }
  return 'default-workspace';
}

function getActiveWorkspace(): StoredWorkspace {
  return getOrCreateWorkspace(getActiveWorkspaceKey());
}

function safeNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeInvoicePayload(raw: Partial<StoredInvoice>, existing?: StoredInvoice): StoredInvoice {
  const now = new Date().toISOString();
  const items: StoredLineItem[] = Array.isArray(raw.items)
    ? raw.items.map((item, idx) => {
        const qty = Math.max(1, safeNumber(item.quantity, 1));
        const purchasePrice = Math.max(0, safeNumber(item.purchasePrice, 0));
        const sellingPrice = Math.max(0, safeNumber(item.sellingPrice, 0));
        const originalPrice =
          item.originalPrice !== undefined ? Math.max(0, safeNumber(item.originalPrice, 0)) : undefined;
        const lineTotal = Number((qty * sellingPrice).toFixed(2));
        const lineCost = Number((qty * purchasePrice).toFixed(2));
        return {
          id: String(item.id || `item-${Date.now()}-${idx}`),
          productId: item.productId ? String(item.productId) : undefined,
          productName: String(item.productName || '').trim(),
          size: item.size ? String(item.size).trim() : '',
          color: item.color ? String(item.color).trim() : '',
          quantity: qty,
          originalPrice,
          purchasePrice,
          sellingPrice,
          lineTotal,
          lineCost,
          lineProfit: Number((lineTotal - lineCost).toFixed(2)),
        };
      })
    : [];

  const subtotal = Number(items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
  const totalPurchaseCost = Number(items.reduce((s, i) => s + i.lineCost, 0).toFixed(2));
  const discount = Math.max(0, safeNumber(raw.discount, 0));
  const gstPercent = Math.max(0, safeNumber(raw.gstPercent, 0));
  const taxable = Math.max(0, subtotal - discount);
  const gstAmount = Number(((taxable * gstPercent) / 100).toFixed(2));
  const deliveryCharge = Math.max(0, safeNumber(raw.deliveryCharge, 0));
  const totalAmount = Number((taxable + gstAmount + deliveryCharge).toFixed(2));
  const paidAmount = Number(Math.min(totalAmount, Math.max(0, safeNumber(raw.paidAmount, 0))).toFixed(2));
  const dueAmount = Number(Math.max(0, totalAmount - paidAmount).toFixed(2));
  const profitAmount = Number((taxable - totalPurchaseCost).toFixed(2));

  const validMethod: StoredInvoice['paymentMethod'] =
    raw.paymentMethod === 'UPI' || raw.paymentMethod === 'Bank Transfer' ? raw.paymentMethod : 'Cash';
  const validStatus: StoredInvoice['deliveryStatus'] =
    raw.deliveryStatus === 'Processing' ||
    raw.deliveryStatus === 'Shipped' ||
    raw.deliveryStatus === 'Delivered' ||
    raw.deliveryStatus === 'Returned'
      ? raw.deliveryStatus
      : 'Pending';

  return {
    id: existing ? existing.id : String(raw.id || `inv-${Date.now()}`),
    invoiceNumber: String(raw.invoiceNumber || '').trim(),
    invoiceDate: String(raw.invoiceDate || now.slice(0, 10)),
    deliveryDate: String(raw.deliveryDate || '').trim(),
    orderVia: String(raw.orderVia || 'WhatsApp').trim(),
    clientId: String(raw.clientId || ''),
    customerName: String(raw.customerName || '').trim(),
    customerMobile: String(raw.customerMobile || '').trim(),
    customerWhatsapp: String(raw.customerWhatsapp || '').trim(),
    customerAddress: String(raw.customerAddress || '').trim(),
    customerCityStatePin: String(raw.customerCityStatePin || '').trim(),
    items,
    subtotal,
    discount,
    gstPercent,
    gstAmount,
    deliveryCharge,
    totalAmount,
    paidAmount,
    dueAmount,
    totalPurchaseCost,
    profitAmount,
    paymentMethod: validMethod,
    courierName: String(raw.courierName || '').trim(),
    trackingNumber: String(raw.trackingNumber || '').trim(),
    trackingUrl: String(raw.trackingUrl || '').trim(),
    deliveryStatus: validStatus,
    notes: String(raw.notes || '').trim(),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };
}

function adjustProductStock(
  workspace: StoredWorkspace,
  items: StoredLineItem[],
  direction: -1 | 1
): void {
  for (const item of items) {
    if (!item.productId) continue;
    const prod = workspace.products.find((p) => p.id === item.productId);
    if (prod) {
      const current = safeNumber(prod.stockQty, 0);
      prod.stockQty = Math.max(0, current + direction * item.quantity);
      prod.updatedAt = new Date().toISOString();
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health route
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', app: 'Glamour Galleria' });
  });

  // Geo country detection route (mirrors /api/tools?action=geo Vercel serverless function)
  app.get('/api/geo', (req: Request, res: Response) => {
    handleGeo(
      {
        method: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
        query: req.query as Record<string, string | string[] | undefined>,
        body: req.body,
      },
      res
    );
  });

  // Product URL metadata & image proxy route (mirrors /api/fetch-product Vercel function)
  app.all('/api/fetch-product', (req: Request, res: Response) => {
    void handleFetchProduct(
      {
        method: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
        query: req.query as Record<string, string | string[] | undefined>,
        body: req.body,
      },
      res
    );
  });

  // Google Sheets Webhook background sync proxy (mirrors /api/tools?action=sheets-sync Vercel function)
  app.all('/api/sheets-sync', (req: Request, res: Response) => {
    void handleSheetsSync(
      {
        method: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
        query: req.query as Record<string, string | string[] | undefined>,
        body: req.body,
      },
      res
    );
  });

  // Unified tools route (/api/tools?action=geo|sheets-sync)
  app.all('/api/tools', (req: Request, res: Response) => {
    const bodyObj =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};
    const qAction = Array.isArray(req.query?.action)
      ? req.query.action[0]
      : req.query?.action;
    const explicit = String(qAction || bodyObj.action || '').trim().toLowerCase();
    const action =
      explicit ||
      (req.method === 'POST' || 'webhookUrl' in bodyObj ? 'sheets-sync' : 'geo');
    const reqLike = {
      method: req.method,
      headers: req.headers as Record<string, string | string[] | undefined>,
      query: req.query as Record<string, string | string[] | undefined>,
      body: req.body,
    };
    if (action === 'geo') {
      handleGeo(reqLike, res);
      return;
    }
    if (action === 'sheets-sync' || action === 'sheets_sync') {
      void handleSheetsSync(reqLike, res);
      return;
    }
    res.status(400).json({ error: 'Unsupported tools action.' });
  });

  // Product image category detection route (mirrors /api/ai?action=detect-category Vercel function)
  app.post('/api/detect-category', (req: Request, res: Response) => {
    void handleDetectCategory(
      {
        method: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
        query: req.query as Record<string, string | string[] | undefined>,
        body: req.body,
      },
      res
    );
  });

  // Customer storefront visual image search route (mirrors /api/ai?action=visual-search Vercel function)
  app.post('/api/visual-search', (req: Request, res: Response) => {
    void handleVisualSearch(
      {
        method: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
        query: req.query as Record<string, string | string[] | undefined>,
        body: req.body,
      },
      res
    );
  });

  // Unified AI route (/api/ai?action=chat|detect-category|visual-search)
  app.post('/api/ai/chat', (req: Request, res: Response) => {
    void handleAssistantChat(
      {
        method: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
        query: req.query as Record<string, string | string[] | undefined>,
        body: req.body,
      },
      res
    );
  });

  app.all('/api/ai', (req: Request, res: Response) => {
    const reqLike = {
      method: req.method,
      headers: req.headers as Record<string, string | string[] | undefined>,
      query: req.query as Record<string, string | string[] | undefined>,
      body: req.body,
    };
    if (req.method === 'OPTIONS') {
      void handleAssistantChat(reqLike, res);
      return;
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS');
      res.status(405).json({ error: 'Method not allowed. Use POST.' });
      return;
    }
    const bodyObj =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};
    const qAction = Array.isArray(req.query?.action)
      ? req.query.action[0]
      : req.query?.action;
    const explicit = String(qAction || bodyObj.action || '').trim().toLowerCase();
    const action =
      explicit ||
      ('message' in bodyObj
        ? 'chat'
        : 'imageUrl' in bodyObj && !('imageBase64' in bodyObj)
        ? 'detect-category'
        : 'imageBase64' in bodyObj
        ? 'visual-search'
        : '');
    if (action === 'chat' || action === 'assistant-chat' || action === 'assistant_chat') {
      void handleAssistantChat(reqLike, res);
      return;
    }
    if (action === 'detect-category' || action === 'detect_category') {
      void handleDetectCategory(reqLike, res);
      return;
    }
    if (action === 'visual-search' || action === 'visual_search') {
      void handleVisualSearch(reqLike, res);
      return;
    }
    res.status(400).json({ error: 'Unsupported AI action.' });
  });

  // 6-DIGIT EMAIL OTP DELIVERY & VERIFICATION (SMTP)
  const ADMIN_OTP_EMAIL = 'rahulhaldar.in@gmail.com';
  const OTP_EXPIRY_MS = 5 * 60 * 1000;
  const CUSTOMER_RECOVERY_OTP_EXPIRY_MS = 10 * 60 * 1000;
  const OTP_MAX_VERIFY_ATTEMPTS = 5;
  const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
  const ALLOWED_OTP_PURPOSES = new Set([
    'customer_register',
    'seller_register',
    'customer_forgot_password',
    'seller_forgot_password',
    'admin_login',
    'gg_kyc_verify',
    'gg_phone_login',
  ]);
  const otpSecretSource = process.env.OTP_SECRET || process.env.SMTP_PASS || '';
  const OTP_SIGNING_SECRET: Buffer = otpSecretSource
    ? crypto.createHash('sha256').update(otpSecretSource).digest()
    : crypto.randomBytes(32);
  const otpCooldownMap = new Map<string, number>();
  const otpVerifyAttemptsMap = new Map<string, number>();

  const getOtpExpiryMsForPurpose = (purpose: string): number =>
    purpose === 'customer_forgot_password'
      ? CUSTOMER_RECOVERY_OTP_EXPIRY_MS
      : OTP_EXPIRY_MS;

  const isValidGeneralEmail = (email: string): boolean =>
    /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) &&
    !email.endsWith('@customers.glamourgalleria.top');

  const escapeHtml = (val: string): string =>
    val
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const signOtpChallenge = (payload: Record<string, unknown>): string => {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', OTP_SIGNING_SECRET)
      .update(encoded)
      .digest('hex');
    return `${encoded}.${sig}`;
  };

  const verifyOtpChallenge = (
    token: string
  ): {
    otpId: string;
    email: string;
    purpose: string;
    salt: string;
    otpHash: string;
    expiresAtMs: number;
  } | null => {
    const parts = String(token || '').split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [encoded, sigHex] = parts;
    const expectedHex = crypto
      .createHmac('sha256', OTP_SIGNING_SECRET)
      .update(encoded)
      .digest('hex');
    const sigBuf = Buffer.from(sigHex, 'utf8');
    const expectedBuf = Buffer.from(expectedHex, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
        otpId?: string;
        email?: string;
        purpose?: string;
        salt?: string;
        otpHash?: string;
        expiresAtMs?: number;
      };
      if (
        !parsed.otpId ||
        !parsed.email ||
        !parsed.purpose ||
        !parsed.salt ||
        !parsed.otpHash ||
        typeof parsed.expiresAtMs !== 'number'
      ) {
        return null;
      }
      return {
        otpId: parsed.otpId,
        email: parsed.email,
        purpose: parsed.purpose,
        salt: parsed.salt,
        otpHash: parsed.otpHash,
        expiresAtMs: parsed.expiresAtMs,
      };
    } catch {
      return null;
    }
  };

  const handleOtpSend = async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { email?: unknown; purpose?: unknown };
      const purpose = String(body.purpose || '').trim();
      if (!ALLOWED_OTP_PURPOSES.has(purpose)) {
        res.status(400).json({ error: 'Invalid OTP purpose.' });
        return;
      }

      const targetEmail =
        purpose === 'admin_login'
          ? ADMIN_OTP_EMAIL
          : String(body.email || '').trim().toLowerCase();

      if (
        purpose === 'customer_forgot_password' ||
        purpose === 'gg_kyc_verify' ||
        purpose === 'gg_phone_login'
      ) {
        if (!isValidGeneralEmail(targetEmail)) {
          res.status(400).json({
            error: 'Please provide a valid email address for OTP verification.',
          });
          return;
        }
      } else if (!/^[a-z0-9._%+-]+@gmail\.com$/i.test(targetEmail)) {
        res.status(400).json({
          error: 'Please enter a valid @gmail.com email address for OTP verification.',
        });
        return;
      }

      const nowMs = Date.now();
      const cooldownKey = `${purpose}:${targetEmail}`;
      const nextAllowedMs = otpCooldownMap.get(cooldownKey) || 0;
      if (nextAllowedMs > nowMs) {
        const waitSec = Math.ceil((nextAllowedMs - nowMs) / 1000);
        res.status(429).json({
          error: `Please wait ${waitSec}s before requesting another OTP.`,
          retryAfterSec: waitSec,
        });
        return;
      }

      const smtpHost = String(process.env.SMTP_HOST || '').trim();
      const rawPort = String(process.env.SMTP_PORT || '587').trim();
      const smtpPort = Number(rawPort || 587);
      const smtpUser = String(process.env.SMTP_USER || '').trim();
      const smtpPass = String(process.env.SMTP_PASS || '').trim();
      const fromEmail = String(process.env.OTP_FROM_EMAIL || smtpUser).trim();

      const missingEnv: string[] = [];
      if (!smtpHost) missingEnv.push('SMTP_HOST');
      if (!smtpUser) missingEnv.push('SMTP_USER');
      if (!smtpPass) missingEnv.push('SMTP_PASS');
      if (!fromEmail) missingEnv.push('OTP_FROM_EMAIL');
      if (!Number.isFinite(smtpPort) || smtpPort <= 0) missingEnv.push('SMTP_PORT');

      if (missingEnv.length > 0) {
        res.status(503).json({
          error: `Email OTP service is not configured yet (Missing: ${missingEnv.join(', ')}).`,
          code: 'SMTP_NOT_CONFIGURED',
          missingEnv,
          smtpConfigured: false,
          hint: 'Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and OTP_FROM_EMAIL in your server/Vercel environment variables to enable live Email OTP delivery.',
        });
        return;
      }

      const expiryMs = getOtpExpiryMsForPurpose(purpose);
      const expiryMinutes = Math.round(expiryMs / 60000);
      const code = crypto.randomInt(100000, 1000000).toString();
      const otpId = `otp-${crypto.randomUUID()}`;
      const salt = crypto.randomBytes(16).toString('hex');
      const otpHash = crypto
        .createHash('sha256')
        .update(`${salt}:${targetEmail}:${purpose}:${code}`)
        .digest('hex');
      const expiresAtMs = nowMs + expiryMs;
      const resendAvailableAtMs = nowMs + OTP_RESEND_COOLDOWN_MS;

      const purposeLabelMap: Record<string, string> = {
        customer_register: 'New Customer Account Registration',
        seller_register: 'New Seller Account Registration',
        customer_forgot_password: 'Customer Password Reset',
        seller_forgot_password: 'Seller Password Reset',
        admin_login: 'Admin Panel Sign-In Verification',
        gg_kyc_verify: 'GG MESSAGE Email KYC Verification',
        gg_phone_login: 'GG MESSAGE Account Sign-In Verification',
      };
      const purposeLabel = purposeLabelMap[purpose] || 'Verification';
      const isGgMessagePurpose = purpose === 'gg_kyc_verify' || purpose === 'gg_phone_login';
      const brandTitle = isGgMessagePurpose ? 'GG MESSAGE' : 'Glamour Galleria';
      const accentHex = isGgMessagePurpose ? '#0F4C5C' : '#7E22CE';
      const borderHex = isGgMessagePurpose ? '#CCFBF1' : '#EFE2F5';
      const bgHex = isGgMessagePurpose ? '#F0F7F8' : '#FDF9FC';

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      try {
        await transporter.sendMail({
          from: `"${brandTitle}" <${fromEmail}>`,
          to: targetEmail,
          subject: `${brandTitle} - Your 6-Digit OTP (${purposeLabel})`,
          text: `Your ${brandTitle} 6-digit verification code for ${purposeLabel} is: ${code}\n\nThis code is valid for ${expiryMinutes} minutes. Do not share this code with anyone.`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid ${borderHex}; border-radius: 16px; background: ${bgHex}; color: #1F122B;">
              <h2 style="margin: 0 0 8px; color: ${accentHex}; font-size: 20px;">${escapeHtml(brandTitle)}</h2>
              <p style="margin: 0 0 16px; font-size: 13px; color: #5B4B6B;">${escapeHtml(purposeLabel)}</p>
              <p style="margin: 0 0 12px; font-size: 14px;">Use the 6-digit OTP below to complete your verification:</p>
              <div style="margin: 16px 0; padding: 14px 20px; background: #FFFFFF; border: 1px solid ${borderHex}; border-radius: 12px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: ${accentHex}; font-family: monospace;">
                ${escapeHtml(code)}
              </div>
              <p style="margin: 0; font-size: 12px; color: #6B5B7B;">This code expires in <strong>${expiryMinutes} minutes</strong>. If you did not request this code, you can safely ignore this email.</p>
            </div>
          `,
        });
      } catch (mailErr: unknown) {
        const errObj =
          mailErr && typeof mailErr === 'object'
            ? (mailErr as { code?: string; responseCode?: number; message?: string })
            : {};
        const errCode = String(
          errObj.code || (errObj.responseCode ? `SMTP_${errObj.responseCode}` : 'SMTP_SEND_FAILED')
        );
        const errDetail = String(errObj.message || 'SMTP connection failed').slice(0, 180);
        console.error('OTP SMTP sendMail error:', errCode, errDetail);
        res.status(502).json({
          error: `Email delivery failed (${errCode}). Check your SMTP credentials and try again.`,
          code: errCode,
          hint: 'Verify SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (Gmail App Password), and OTP_FROM_EMAIL in server environment variables.',
        });
        return;
      }

      otpCooldownMap.set(cooldownKey, resendAvailableAtMs);

      const challengeToken = signOtpChallenge({
        otpId,
        email: targetEmail,
        purpose,
        salt,
        otpHash,
        expiresAtMs,
      });

      res.json({
        otpId,
        email: targetEmail,
        purpose,
        otpHash,
        expiresAt: new Date(expiresAtMs).toISOString(),
        resendAvailableAt: new Date(resendAvailableAtMs).toISOString(),
        challengeToken,
      });
    } catch (err) {
      console.error('OTP send error:', err);
      res.status(500).json({
        error: 'Could not send Email OTP. Please verify your SMTP configuration and try again.',
      });
    }
  };

  const handleOtpVerify = (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      otpId?: unknown;
      email?: unknown;
      purpose?: unknown;
      code?: unknown;
      challengeToken?: unknown;
    };
    const otpId = String(body.otpId || '').trim();
    const purpose = String(body.purpose || '').trim();
    const code = String(body.code || '').trim();
    const challengeToken = String(body.challengeToken || '').trim();

    if (!ALLOWED_OTP_PURPOSES.has(purpose)) {
      res.status(400).json({ verified: false, error: 'Invalid OTP purpose.' });
      return;
    }

    const targetEmail =
      purpose === 'admin_login'
        ? ADMIN_OTP_EMAIL
        : String(body.email || '').trim().toLowerCase();

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({
        verified: false,
        error: 'Please enter the exact 6-digit OTP code.',
      });
      return;
    }

    const challenge = verifyOtpChallenge(challengeToken);
    if (
      !challenge ||
      challenge.otpId !== otpId ||
      challenge.email !== targetEmail ||
      challenge.purpose !== purpose
    ) {
      res.status(400).json({
        verified: false,
        error: 'OTP session is invalid. Please request a new OTP.',
      });
      return;
    }

    const expiryMinutes = Math.round(getOtpExpiryMsForPurpose(purpose) / 60000);
    if (Date.now() > challenge.expiresAtMs) {
      res.status(400).json({
        verified: false,
        expired: true,
        error: `This OTP has expired (${expiryMinutes}-minute limit). Please resend a new OTP.`,
      });
      return;
    }

    const currentAttempts = otpVerifyAttemptsMap.get(otpId) || 0;
    if (currentAttempts >= OTP_MAX_VERIFY_ATTEMPTS) {
      res.status(429).json({
        verified: false,
        error:
          'Maximum verification attempts (5) exceeded. Please request a new OTP.',
      });
      return;
    }

    const candidateHash = crypto
      .createHash('sha256')
      .update(`${challenge.salt}:${targetEmail}:${purpose}:${code}`)
      .digest('hex');

    const candidateBuf = Buffer.from(candidateHash, 'utf8');
    const expectedBuf = Buffer.from(challenge.otpHash, 'utf8');
    if (
      candidateBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      otpVerifyAttemptsMap.set(otpId, currentAttempts + 1);
      res.status(400).json({
        verified: false,
        error: 'Incorrect 6-digit OTP code. Please check your email and try again.',
      });
      return;
    }

    otpVerifyAttemptsMap.delete(otpId);
    res.json({ verified: true, otpId, email: targetEmail, purpose });
  };

  app.get('/api/otp', (_req: Request, res: Response) => {
    const smtpConfigured = Boolean(
      String(process.env.SMTP_HOST || '').trim() &&
        String(process.env.SMTP_USER || '').trim() &&
        String(process.env.SMTP_PASS || '').trim() &&
        String(process.env.OTP_FROM_EMAIL || process.env.SMTP_USER || '').trim()
    );
    res.json({ ok: true, service: 'gg-otp', smtpConfigured });
  });
  app.post('/api/otp/send', handleOtpSend);
  app.post('/api/otp/verify', handleOtpVerify);
  app.post('/api/otp', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const qAction = Array.isArray(req.query?.action)
      ? req.query.action[0]
      : req.query?.action;
    const explicitAction = String(qAction || body.action || '').trim().toLowerCase();
    const action =
      explicitAction ||
      ('code' in body || 'challengeToken' in body || 'otpId' in body ? 'verify' : 'send');
    if (action === 'send') {
      await handleOtpSend(req, res);
      return;
    }
    if (action === 'verify') {
      handleOtpVerify(req, res);
      return;
    }
    res.status(400).json({ error: 'Unsupported OTP action. Use action=send or action=verify.' });
  });

  const FIREBASE_PROJECT_ID = 'rahul-bill';
  const AUTHORIZED_ADMIN_EMAILS = new Set([
    'rahulhaldar.in1@gmail.com',
    'rahulhaldar.in@gmail.com',
    'mohontopuja27@gmail.com',
    'ejaddarsudip402@gmail.com',
  ]);
  let cachedGoogleCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

  const getGooglePublicCerts = async (): Promise<Record<string, string>> => {
    if (cachedGoogleCerts && cachedGoogleCerts.expiresAtMs > Date.now()) {
      return cachedGoogleCerts.certs;
    }
    const response = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
    );
    if (!response.ok) {
      throw new Error('Failed to fetch Firebase public verification certificates.');
    }
    const cacheControl = response.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
    const certs = (await response.json()) as Record<string, string>;
    cachedGoogleCerts = {
      certs,
      expiresAtMs: Date.now() + Math.max(60, maxAgeSec) * 1000,
    };
    return certs;
  };

  const verifyAuthorizedAdminToken = async (
    authHeader?: string
  ): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> => {
    const raw = String(authHeader || '').trim();
    if (!raw.startsWith('Bearer ')) {
      return { ok: false, status: 401, error: 'Missing Admin Google authentication token.' };
    }
    const token = raw.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
      return { ok: false, status: 401, error: 'Invalid authentication token format.' };
    }
    try {
      const [headerB64, payloadB64, sigB64] = parts;
      const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
        alg?: string;
        kid?: string;
      };
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        aud?: string;
        iss?: string;
        sub?: string;
        exp?: number;
        iat?: number;
        email?: string;
        email_verified?: boolean;
      };
      if (header.alg !== 'RS256' || !header.kid) {
        return { ok: false, status: 401, error: 'Unsupported token algorithm.' };
      }
      const certs = await getGooglePublicCerts();
      const certPem = certs[header.kid];
      if (!certPem) {
        return { ok: false, status: 401, error: 'Unrecognized signing certificate.' };
      }
      const signatureValid = crypto.verify(
        'RSA-SHA256',
        Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'),
        certPem,
        Buffer.from(sigB64, 'base64url')
      );
      if (!signatureValid) {
        return { ok: false, status: 401, error: 'Invalid authentication token signature.' };
      }
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        payload.aud !== FIREBASE_PROJECT_ID ||
        payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
        !payload.sub ||
        typeof payload.exp !== 'number' ||
        payload.exp <= nowSec
      ) {
        return { ok: false, status: 401, error: 'Authentication session expired or invalid.' };
      }
      const email = String(payload.email || '').trim().toLowerCase();
      if (!email || payload.email_verified !== true || !AUTHORIZED_ADMIN_EMAILS.has(email)) {
        return {
          ok: false,
          status: 403,
          error: 'Access Denied: Unauthorized Admin Account',
        };
      }
      return { ok: true, email };
    } catch {
      return { ok: false, status: 401, error: 'Failed to verify Admin session token.' };
    }
  };

  const handleOffersSend = async (req: Request, res: Response) => {
    try {
      const authCheck = await verifyAuthorizedAdminToken(req.headers.authorization);
      if ('error' in authCheck) {
        res.status(authCheck.status).json({ error: authCheck.error });
        return;
      }

      const body = (req.body || {}) as {
        to?: unknown;
        subject?: unknown;
        message?: unknown;
        html?: unknown;
        category?: unknown;
        recipients?: unknown;
      };

      const DEFAULT_WELCOME_SUBJECT =
        "Welcome to Glamour Galleria — You're Invited to Shop!";
      const DEFAULT_WELCOME_MESSAGE =
        'You are warmly invited to shop our latest collections at Glamour Galleria! Explore exclusive fashion, cosmetics, and winter wear.';

      const rawMessage = String(body.message || '').trim();
      const rawHtml = String(body.html || '').trim();
      const fallbackPlainFromHtml = rawHtml
        ? rawHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : '';

      const subject = String(body.subject || '').trim() || DEFAULT_WELCOME_SUBJECT;
      const message = rawMessage || fallbackPlainFromHtml || DEFAULT_WELCOME_MESSAGE;
      const category = String(body.category || '').trim() || 'All Categories';

      if (subject.length > 200) {
        res.status(400).json({ error: 'Email subject cannot exceed 200 characters.' });
        return;
      }
      if (message.length > 6000) {
        res.status(400).json({ error: 'Offer or notice message cannot exceed 6000 characters.' });
        return;
      }

      const uniqueRecipients = new Map<string, { email: string; name: string }>();
      const addNormalizedRecipient = (rawEmail: unknown, rawName?: unknown) => {
        const email = String(rawEmail || '').trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
        if (!uniqueRecipients.has(email)) {
          uniqueRecipients.set(email, {
            email,
            name: String(rawName || 'Valued Customer').trim() || 'Valued Customer',
          });
        }
      };

      if (Array.isArray(body.recipients)) {
        for (const item of body.recipients) {
          if (typeof item === 'string') {
            addNormalizedRecipient(item);
          } else if (item && typeof item === 'object') {
            const recObj = item as { email?: unknown; name?: unknown };
            addNormalizedRecipient(recObj.email, recObj.name);
          }
        }
      }

      if (typeof body.to === 'string') {
        for (const part of body.to.split(/[\s,;]+/)) {
          addNormalizedRecipient(part);
        }
      } else if (Array.isArray(body.to)) {
        for (const item of body.to) {
          if (typeof item === 'string') {
            addNormalizedRecipient(item);
          } else if (item && typeof item === 'object') {
            const toObj = item as { email?: unknown; name?: unknown };
            addNormalizedRecipient(toObj.email, toObj.name);
          }
        }
      }

      const recipientList = Array.from(uniqueRecipients.values()).slice(0, 100);
      if (recipientList.length === 0) {
        res.status(400).json({ error: 'No valid recipient email address was provided.' });
        return;
      }

      const smtpHost = String(process.env.SMTP_HOST || '').trim();
      const smtpPort = Number(process.env.SMTP_PORT || 587);
      const smtpUser = String(process.env.SMTP_USER || '').trim();
      const smtpPass = String(process.env.SMTP_PASS || '').trim();
      const fromEmail = String(process.env.OTP_FROM_EMAIL || smtpUser).trim();

      if (!smtpHost || !smtpUser || !smtpPass || !fromEmail || !Number.isFinite(smtpPort)) {
        res.status(503).json({
          error:
            'SMTP email service is not configured yet. Please configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and OTP_FROM_EMAIL environment variables.',
        });
        return;
      }

      const senderDisplay = `"Glamour Galleria" <${fromEmail}>`;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const logs: Array<{
        email: string;
        name: string;
        status: 'sent' | 'failed';
        error?: string;
      }> = [];
      let sentCount = 0;
      let failedCount = 0;

      const formattedParagraphs = rawMessage
        ? rawMessage
            .split(/\r?\n/)
            .map((line) =>
              line.trim()
                ? `<p style="margin:0 0 12px;line-height:1.6;">${escapeHtml(line)}</p>`
                : '<div style="height:8px;"></div>'
            )
            .join('')
        : rawHtml ||
          message
            .split(/\r?\n/)
            .map((line) =>
              line.trim()
                ? `<p style="margin:0 0 12px;line-height:1.6;">${escapeHtml(line)}</p>`
                : '<div style="height:8px;"></div>'
            )
            .join('');

      const CUSTOMER_PANEL_URL = 'https://glamourgalleria.top';
      const sendSingleRecipient = async (recipient: { email: string; name: string }) => {
        try {
          const personalizedHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #EFE2F5; border-radius: 16px; background: #FDF9FC; color: #1F122B;">
              <div style="border-bottom: 1px solid #EDE1F4; padding-bottom: 14px; margin-bottom: 18px;">
                <h2 style="margin: 0; color: #6D28D9; font-size: 22px;">Glamour Galleria</h2>
                ${category ? `<p style="margin: 4px 0 0; font-size: 12px; color: #7E22CE; font-weight: bold;">${escapeHtml(category)}</p>` : ''}
              </div>
              <p style="margin: 0 0 14px; font-size: 14px;">Hello <strong>${escapeHtml(recipient.name)}</strong>,</p>
              <div style="font-size: 14px; color: #2E1F3D; background: #FFFFFF; border: 1px solid #EFE2F5; border-radius: 12px; padding: 18px;">
                ${formattedParagraphs}
              </div>
              <div style="margin: 20px 0 8px; text-align: center;">
                <a href="${CUSTOMER_PANEL_URL}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 24px; border-radius: 10px; background-color: #7E22CE; background: linear-gradient(135deg, #DB2777, #7E22CE); color: #FFFFFF; text-decoration: none; font-weight: bold; font-size: 14px;">Visit Glamour Galleria</a>
                <div style="margin-top: 8px; font-size: 11px; color: #6B5B7B;">
                  Shop now: <a href="${CUSTOMER_PANEL_URL}" target="_blank" rel="noopener noreferrer" style="color: #7E22CE; text-decoration: underline;">${CUSTOMER_PANEL_URL}</a>
                </div>
              </div>
              <p style="margin: 18px 0 0; font-size: 12px; color: #6B5B7B;">Warm regards,<br/><strong>Glamour Galleria</strong></p>
            </div>
          `;
          const personalizedText = `Hello ${recipient.name},\n\n${message}\n\nVisit Glamour Galleria: ${CUSTOMER_PANEL_URL}\n\nWarm regards,\nGlamour Galleria`;

          await transporter.sendMail({
            from: senderDisplay,
            to: recipient.email,
            subject,
            text: personalizedText,
            html: personalizedHtml,
          });
          sentCount += 1;
          return { email: recipient.email, name: recipient.name, status: 'sent' as const };
        } catch (sendErr) {
          failedCount += 1;
          return {
            email: recipient.email,
            name: recipient.name,
            status: 'failed' as const,
            error: sendErr instanceof Error ? sendErr.message : 'Delivery failed',
          };
        }
      };

      const CHUNK_SIZE = 5;
      for (let i = 0; i < recipientList.length; i += CHUNK_SIZE) {
        const chunk = recipientList.slice(i, i + CHUNK_SIZE);
        const chunkLogs = await Promise.all(chunk.map((r) => sendSingleRecipient(r)));
        logs.push(...chunkLogs);
      }

      res.json({
        totalRequested: recipientList.length,
        sentCount,
        failedCount,
        senderDisplay,
        logs,
      });
    } catch (err) {
      console.error('Smart offers mail error:', err);
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      res.status(500).json({
        error: `Could not send Smart Offers Mail. Please verify your SMTP configuration and try again.${detail}`,
      });
    }
  };

  app.post('/api/offers/send', handleOffersSend);
  app.post('/api/offers', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const qAction = Array.isArray(req.query?.action)
      ? req.query.action[0]
      : req.query?.action;
    const action = String(qAction || body.action || 'send').trim().toLowerCase();
    if (action !== 'send') {
      res.status(400).json({ error: 'Unsupported offers action. Use action=send.' });
      return;
    }
    await handleOffersSend(req, res);
  });

  const handleOrderConfirmEmail = async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        orderId?: unknown;
        eventType?: unknown;
        event?: unknown;
      };
      const orderId = String(body.orderId || '').trim();
      const rawEventType = body.eventType ?? body.event;
      const eventType = rawEventType === 'confirmed' ? 'confirmed' : 'placed';

      if (!/^[a-zA-Z0-9_-]{4,128}$/.test(orderId)) {
        res.status(400).json({ error: 'Valid orderId is required.' });
        return;
      }

      const smtpHost = String(process.env.SMTP_HOST || '').trim();
      const smtpPort = Number(process.env.SMTP_PORT || 587);
      const smtpUser = String(process.env.SMTP_USER || '').trim();
      const smtpPass = String(process.env.SMTP_PASS || '').trim();
      const fromEmail = String(process.env.OTP_FROM_EMAIL || smtpUser).trim();

      if (!smtpHost || !smtpUser || !smtpPass || !fromEmail || !Number.isFinite(smtpPort)) {
        res.json({ ok: true, skipped: true, reason: 'SMTP not configured' });
        return;
      }

      const decodeRestVal = (val: Record<string, unknown> | undefined): unknown => {
        if (!val || typeof val !== 'object') return undefined;
        if ('stringValue' in val) return val.stringValue;
        if ('integerValue' in val) return Number(val.integerValue);
        if ('doubleValue' in val) return Number(val.doubleValue);
        if ('booleanValue' in val) return Boolean(val.booleanValue);
        if ('arrayValue' in val) {
          const arr = val.arrayValue as { values?: Array<Record<string, unknown>> } | undefined;
          return (arr?.values || []).map((v) => decodeRestVal(v));
        }
        if ('mapValue' in val) {
          const out: Record<string, unknown> = {};
          const m = val.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined;
          for (const [k, v] of Object.entries(m?.fields || {})) {
            out[k] = decodeRestVal(v);
          }
          return out;
        }
        return undefined;
      };

      const fetchDoc = async (colName: string, docId: string) => {
        const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(colName)}/${encodeURIComponent(docId)}`;
        const docRes = await fetch(url);
        if (!docRes.ok) return null;
        const json = (await docRes.json()) as { fields?: Record<string, Record<string, unknown>> };
        if (!json.fields) return null;
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(json.fields)) {
          out[k] = decodeRestVal(v);
        }
        return out;
      };

      const order = await fetchDoc('orders', orderId);
      if (!order) {
        res.status(404).json({ error: 'Order record not found.' });
        return;
      }

      let recipientEmail = String(order.customerEmail || '').trim().toLowerCase();
      const clientId = String(order.clientId || '').trim();
      if (!recipientEmail && /^[a-zA-Z0-9_-]{4,128}$/.test(clientId)) {
        const clientDoc = await fetchDoc('clients', clientId);
        if (clientDoc) {
          recipientEmail = String(clientDoc.email || '').trim().toLowerCase();
        }
      }

      if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
        res.json({ ok: true, skipped: true, reason: 'Customer email unavailable' });
        return;
      }

      const orderNumber = String(order.orderNumber || orderId);
      const customerName = String(order.customerName || 'Valued Customer');
      const orderDate = String(order.orderDate || '');
      const estDelivery = String(order.estimatedDeliveryDate || 'Within 5 days');
      const paymentMethod =
        order.paymentMethod === 'UPI' ? 'Online Payment (UPI)' : 'Cash on Delivery (COD)';
      const totalAmount = Number(order.totalAmount || 0);
      const deliveryCharge = Number(order.deliveryCharge || 0);

      const rawItems = Array.isArray(order.items)
        ? (order.items as Array<Record<string, unknown>>)
        : [
            {
              productName: order.productName,
              productSize: order.productSize,
              quantity: order.quantity,
              unitPrice: order.unitPrice,
              lineTotal: order.subtotal ?? order.totalAmount,
              selectedImageUrl: order.selectedImageUrl || order.imageDataUrl,
            },
          ];

      const safeImg = (raw?: unknown) => {
        const s = String(raw || '').trim();
        try {
          const u = new URL(s);
          return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
        } catch {
          return '';
        }
      };

      const itemsHtml = rawItems
        .map((it) => {
          const title = escapeHtml(String(it.productName || 'Product'));
          const sizeText = it.productSize ? `Size: ${escapeHtml(String(it.productSize))}` : '';
          const qty = Math.max(1, Number(it.quantity || 1));
          const lineTotal = Number(it.lineTotal || Number(it.unitPrice || 0) * qty);
          const imgUrl = safeImg(it.selectedImageUrl || it.imageDataUrl);
          return `<tr>
            <td style="padding:10px 8px;border-bottom:1px solid #F4ECF8;width:64px;">
              ${imgUrl ? `<img src="${escapeHtml(imgUrl)}" alt="${title}" width="56" height="56" style="width:56px;height:56px;object-fit:cover;border-radius:8px;border:1px solid #E6D9EE;display:block;" />` : ''}
            </td>
            <td style="padding:10px 8px;border-bottom:1px solid #F4ECF8;font-size:13px;color:#1F122B;">
              <div style="font-weight:bold;">${title}</div>
              <div style="font-size:12px;color:#6B5B7B;">${[sizeText, `Qty: ${qty}`].filter(Boolean).join(' &middot; ')}</div>
            </td>
            <td style="padding:10px 8px;border-bottom:1px solid #F4ECF8;text-align:right;font-size:13px;font-weight:bold;color:#7E22CE;">₹${lineTotal.toLocaleString('en-IN')}</td>
          </tr>`;
        })
        .join('');

      const isConfirmedEvent = eventType === 'confirmed';
      const subject = isConfirmedEvent
        ? `Order Confirmed: ${orderNumber} — Glamour Galleria`
        : `Order Confirmation: ${orderNumber} Received — Glamour Galleria`;
      const headline = isConfirmedEvent
        ? `Great news! Your order ${orderNumber} is confirmed.`
        : `Thank you for your order! (${orderNumber})`;
      const addressLine = [order.customerAddress, order.customerCity, order.customerState, order.customerPinCode]
        .filter(Boolean)
        .map((s) => String(s))
        .join(', ');

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });

      await transporter.sendMail({
        from: `"Glamour Galleria" <${fromEmail}>`,
        to: recipientEmail,
        subject,
        text: `Hello ${customerName},\n\n${headline}\nOrder #: ${orderNumber}\nDate: ${orderDate}\nEst. Delivery: ${estDelivery}\nPayment: ${paymentMethod}\nTotal: ₹${totalAmount}\nAddress: ${addressLine}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;border:1px solid #EFE2F5;border-radius:16px;background:#FDF9FC;color:#1F122B;">
          <h2 style="margin:0 0 8px;color:#6D28D9;">Glamour Galleria</h2>
          <p style="margin:0 0 12px;font-weight:bold;color:#DB2777;">${escapeHtml(headline)}</p>
          <p style="font-size:14px;">Hello <strong>${escapeHtml(customerName)}</strong>,</p>
          <div style="background:#fff;border:1px solid #EFE2F5;border-radius:12px;padding:14px;margin:14px 0;">
            <div style="font-size:12px;color:#6B5B7B;margin-bottom:8px;"><strong>Order #:</strong> ${escapeHtml(orderNumber)} &middot; <strong>Date:</strong> ${escapeHtml(orderDate)} &middot; <strong>Est. Delivery:</strong> ${escapeHtml(estDelivery)}</div>
            <table style="width:100%;border-collapse:collapse;">${itemsHtml}</table>
            ${deliveryCharge > 0 ? `<div style="text-align:right;font-size:12px;color:#B45309;padding-top:8px;">COD Delivery Fee: + ₹${deliveryCharge.toLocaleString('en-IN')}</div>` : ''}
            <div style="text-align:right;font-size:15px;font-weight:bold;padding-top:10px;border-top:1px solid #F4ECF8;margin-top:8px;">Total Amount: ₹${totalAmount.toLocaleString('en-IN')}</div>
          </div>
          <div style="background:#fff;border:1px solid #EFE2F5;border-radius:12px;padding:12px;font-size:12px;color:#4A3B59;">
            <div><strong>Payment:</strong> ${escapeHtml(paymentMethod)}</div>
            <div><strong>Address:</strong> ${escapeHtml(addressLine)}</div>
          </div>
        </div>`,
      });

      res.json({ ok: true, sentTo: recipientEmail, orderNumber });
    } catch (err) {
      console.error('Order confirmation email error:', err);
      res.json({ ok: false, skipped: true });
    }
  };

  app.post('/api/orders/confirm-email', handleOrderConfirmEmail);
  app.post('/api/orders', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const qAction = Array.isArray(req.query?.action)
      ? req.query.action[0]
      : req.query?.action;
    const action = String(qAction || body.action || 'confirm-email').trim().toLowerCase();
    if (action !== 'confirm-email' && action !== 'confirm_email') {
      res.status(400).json({ error: 'Unsupported orders action. Use action=confirm-email.' });
      return;
    }
    await handleOrderConfirmEmail(req, res);
  });

  // OPEN ADMIN PANEL WORKSPACE ROUTES (No Login Gate)
  app.get('/api/workspace', (_req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    res.json(workspace);
  });

  app.put('/api/workspace/settings', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const body = req.body || {};
    workspace.settings = {
      ...workspace.settings,
      businessName: String(body.businessName || 'Glamour Galleria').trim(),
      tagline: String(body.tagline || 'Your Style, Our Priority').trim(),
      logoDataUrl: String(body.logoDataUrl || ''),
      address: String(body.address || '').trim(),
      mobile: String(body.mobile || '').trim(),
      whatsapp: String(body.whatsapp || '').trim(),
      gstin: String(body.gstin || '').trim(),
      currencySymbol: String(body.currencySymbol || '₹').trim() || '₹',
      currencyCode: String(body.currencyCode || 'INR').trim() || 'INR',
      invoicePrefix: String(body.invoicePrefix || 'GG-').trim() || 'GG-',
      upiId: String(body.upiId || '').trim(),
      upiNumber: String(body.upiNumber || '').trim(),
      bankAccountName: String(body.bankAccountName || '').trim(),
      bankAccountNo: String(body.bankAccountNo || '').trim(),
      bankIfscBranch: String(body.bankIfscBranch || '').trim(),
      invoiceFooterNote: String(body.invoiceFooterNote || '').trim(),
      socialTagLine: String(body.socialTagLine || '').trim(),
      lowStockThreshold: Math.max(1, safeNumber(body.lowStockThreshold, 5)),
    };
    await persistDatabase();
    res.json(workspace.settings);
  });

  // CLIENTS CRUD
  app.post('/api/workspace/clients', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const mobile = String(body.mobile || '').trim();
    if (!name || !mobile) {
      res.status(400).json({ error: 'Customer name and mobile number are required.' });
      return;
    }
    const now = new Date().toISOString();
    const client = {
      id: `cli-${crypto.randomUUID()}`,
      name,
      mobile,
      whatsapp: String(body.whatsapp || mobile).trim(),
      address: String(body.address || '').trim(),
      state: String(body.state || '').trim(),
      city: String(body.city || '').trim(),
      pinCode: String(body.pinCode || '').trim(),
      createdAt: now,
      updatedAt: now,
    };
    workspace.clients.unshift(client);
    await persistDatabase();
    res.status(201).json(client);
  });

  app.put('/api/workspace/clients/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const idx = workspace.clients.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const mobile = String(body.mobile || '').trim();
    if (!name || !mobile) {
      res.status(400).json({ error: 'Customer name and mobile number are required.' });
      return;
    }
    const updated = {
      ...workspace.clients[idx],
      name,
      mobile,
      whatsapp: String(body.whatsapp || mobile).trim(),
      address: String(body.address || '').trim(),
      state: String(body.state || '').trim(),
      city: String(body.city || '').trim(),
      pinCode: String(body.pinCode || '').trim(),
      updatedAt: new Date().toISOString(),
    };
    workspace.clients[idx] = updated;
    await persistDatabase();
    res.json(updated);
  });

  app.delete('/api/workspace/clients/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    workspace.clients = workspace.clients.filter((c) => c.id !== req.params.id);
    await persistDatabase();
    res.json({ ok: true });
  });

  // PRODUCTS CRUD
  app.post('/api/workspace/products', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }
    const now = new Date().toISOString();
    const product = {
      id: `prd-${crypto.randomUUID()}`,
      name,
      imageDataUrl: String(body.imageDataUrl || ''),
      category: String(body.category || 'Fashion').trim(),
      purchasePrice: Math.max(0, safeNumber(body.purchasePrice, 0)),
      sellingPrice: Math.max(0, safeNumber(body.sellingPrice, 0)),
      stockQty: Math.max(0, Math.floor(safeNumber(body.stockQty, 0))),
      lowStockAlert: Math.max(1, Math.floor(safeNumber(body.lowStockAlert, 5))),
      size: String(body.size || '').trim(),
      color: String(body.color || '').trim(),
      createdAt: now,
      updatedAt: now,
    };
    workspace.products.unshift(product);
    await persistDatabase();
    res.status(201).json(product);
  });

  app.put('/api/workspace/products/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const idx = workspace.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }
    const updated = {
      ...workspace.products[idx],
      name,
      imageDataUrl: String(body.imageDataUrl ?? workspace.products[idx].imageDataUrl ?? ''),
      category: String(body.category || 'Fashion').trim(),
      purchasePrice: Math.max(0, safeNumber(body.purchasePrice, 0)),
      sellingPrice: Math.max(0, safeNumber(body.sellingPrice, 0)),
      stockQty: Math.max(0, Math.floor(safeNumber(body.stockQty, 0))),
      lowStockAlert: Math.max(1, Math.floor(safeNumber(body.lowStockAlert, 5))),
      size: String(body.size || '').trim(),
      color: String(body.color || '').trim(),
      updatedAt: new Date().toISOString(),
    };
    workspace.products[idx] = updated;
    await persistDatabase();
    res.json(updated);
  });

  app.delete('/api/workspace/products/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    workspace.products = workspace.products.filter((p) => p.id !== req.params.id);
    await persistDatabase();
    res.json({ ok: true });
  });

  // INVOICES CRUD (with stock & payment sync)
  app.post('/api/workspace/invoices', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const raw = req.body || {};
    if (!String(raw.customerName || '').trim()) {
      res.status(400).json({ error: 'Please select or enter a customer.' });
      return;
    }
    if (!Array.isArray(raw.items) || raw.items.length === 0) {
      res.status(400).json({ error: 'Please add at least one product to the invoice.' });
      return;
    }

    const invoice = normalizeInvoicePayload({
      ...raw,
      id: `inv-${crypto.randomUUID()}`,
    });

    adjustProductStock(workspace, invoice.items, -1);
    workspace.invoices.unshift(invoice);

    let createdPayment = null;
    if (invoice.paidAmount > 0) {
      createdPayment = {
        id: `pay-${crypto.randomUUID()}`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        clientId: invoice.clientId,
        customerName: invoice.customerName,
        totalBill: invoice.totalAmount,
        amountPaid: invoice.paidAmount,
        remainingDueAfter: invoice.dueAmount,
        paymentDate: invoice.invoiceDate,
        paymentMethod: invoice.paymentMethod,
        note: 'Initial invoice payment',
        createdAt: new Date().toISOString(),
      };
      workspace.payments.unshift(createdPayment);
    }

    await persistDatabase();
    res.status(201).json({
      invoice,
      payment: createdPayment,
      products: workspace.products,
    });
  });

  app.put('/api/workspace/invoices/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const idx = workspace.invoices.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const existing = workspace.invoices[idx];
    adjustProductStock(workspace, existing.items, 1);

    const updated = normalizeInvoicePayload(req.body || {}, existing);
    adjustProductStock(workspace, updated.items, -1);
    workspace.invoices[idx] = updated;

    // Keep linked payments consistent with updated customer/invoice info
    workspace.payments = workspace.payments.map((p) =>
      p.invoiceId === updated.id
        ? {
            ...p,
            invoiceNumber: updated.invoiceNumber,
            customerName: updated.customerName,
            totalBill: updated.totalAmount,
          }
        : p
    );

    await persistDatabase();
    res.json({
      invoice: updated,
      products: workspace.products,
      payments: workspace.payments,
    });
  });

  app.delete('/api/workspace/invoices/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const existing = workspace.invoices.find((i) => i.id === req.params.id);
    if (existing) {
      adjustProductStock(workspace, existing.items, 1);
    }
    workspace.invoices = workspace.invoices.filter((i) => i.id !== req.params.id);
    workspace.payments = workspace.payments.filter((p) => p.invoiceId !== req.params.id);
    await persistDatabase();
    res.json({ ok: true, products: workspace.products });
  });

  // PAYMENTS CRUD
  app.post('/api/workspace/payments', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const body = req.body || {};
    const invoice = workspace.invoices.find((i) => i.id === body.invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found for this payment.' });
      return;
    }

    const amountPaid = Number(safeNumber(body.amountPaid, 0).toFixed(2));
    if (amountPaid <= 0) {
      res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      return;
    }

    const nextPaid = Number(Math.min(invoice.totalAmount, invoice.paidAmount + amountPaid).toFixed(2));
    const nextDue = Number(Math.max(0, invoice.totalAmount - nextPaid).toFixed(2));
    invoice.paidAmount = nextPaid;
    invoice.dueAmount = nextDue;
    invoice.updatedAt = new Date().toISOString();

    const validMethod: 'Cash' | 'UPI' | 'Bank Transfer' =
      body.paymentMethod === 'UPI' || body.paymentMethod === 'Bank Transfer'
        ? body.paymentMethod
        : 'Cash';

    const payment = {
      id: `pay-${crypto.randomUUID()}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      clientId: invoice.clientId,
      customerName: invoice.customerName,
      totalBill: invoice.totalAmount,
      amountPaid,
      remainingDueAfter: nextDue,
      paymentDate: String(body.paymentDate || new Date().toISOString().slice(0, 10)),
      paymentMethod: validMethod,
      note: String(body.note || '').trim(),
      createdAt: new Date().toISOString(),
    };
    workspace.payments.unshift(payment);
    await persistDatabase();
    res.status(201).json({ payment, invoice });
  });

  app.delete('/api/workspace/payments/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const payment = workspace.payments.find((p) => p.id === req.params.id);
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    workspace.payments = workspace.payments.filter((p) => p.id !== req.params.id);
    const invoice = workspace.invoices.find((i) => i.id === payment.invoiceId);
    if (invoice) {
      const nextPaid = Number(Math.max(0, invoice.paidAmount - safeNumber(payment.amountPaid, 0)).toFixed(2));
      invoice.paidAmount = nextPaid;
      invoice.dueAmount = Number(Math.max(0, invoice.totalAmount - nextPaid).toFixed(2));
      invoice.updatedAt = new Date().toISOString();
    }
    await persistDatabase();
    res.json({ ok: true, invoice });
  });

  // DELIVERY TRACKING UPDATE
  app.put('/api/workspace/deliveries/:invoiceId', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const invoice = workspace.invoices.find((i) => i.id === req.params.invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const body = req.body || {};
    const validStatus: StoredInvoice['deliveryStatus'] =
      body.deliveryStatus === 'Processing' ||
      body.deliveryStatus === 'Shipped' ||
      body.deliveryStatus === 'Delivered' ||
      body.deliveryStatus === 'Returned'
        ? body.deliveryStatus
        : 'Pending';

    invoice.courierName = String(body.courierName ?? invoice.courierName).trim();
    invoice.trackingNumber = String(body.trackingNumber ?? invoice.trackingNumber).trim();
    invoice.deliveryStatus = validStatus;
    invoice.updatedAt = new Date().toISOString();

    await persistDatabase();
    res.json(invoice);
  });

  // EXPENSES CRUD (for Profit & Loss)
  app.post('/api/workspace/expenses', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const amount = Number(safeNumber(body.amount, 0).toFixed(2));
    if (!title || amount <= 0) {
      res.status(400).json({ error: 'Expense title and positive amount are required.' });
      return;
    }
    const expense = {
      id: `exp-${crypto.randomUUID()}`,
      title,
      category: String(body.category || 'Other'),
      amount,
      expenseDate: String(body.expenseDate || new Date().toISOString().slice(0, 10)),
      note: String(body.note || '').trim(),
      createdAt: new Date().toISOString(),
    };
    workspace.expenses.unshift(expense);
    await persistDatabase();
    res.status(201).json(expense);
  });

  app.delete('/api/workspace/expenses/:id', async (req: Request, res: Response) => {
    const workspace = getActiveWorkspace();
    workspace.expenses = workspace.expenses.filter((e) => e.id !== req.params.id);
    await persistDatabase();
    res.json({ ok: true });
  });

  // BACKUP RESTORE
  app.post('/api/workspace/restore', async (req: Request, res: Response) => {
    const body = req.body || {};
    if (!body || typeof body !== 'object' || !Array.isArray(body.clients) || !Array.isArray(body.invoices)) {
      res.status(400).json({ error: 'Invalid backup file format.' });
      return;
    }
    const defaults = createDefaultWorkspace();
    const restored: StoredWorkspace = {
      settings: {
        ...defaults.settings,
        ...(body.settings && typeof body.settings === 'object' ? body.settings : {}),
      },
      clients: Array.isArray(body.clients) ? body.clients : [],
      products: Array.isArray(body.products) ? body.products : [],
      invoices: Array.isArray(body.invoices)
        ? body.invoices.map((inv: Partial<StoredInvoice>) => normalizeInvoicePayload(inv))
        : [],
      payments: Array.isArray(body.payments) ? body.payments : [],
      expenses: Array.isArray(body.expenses) ? body.expenses : [],
    };
    dbState.workspaces[getActiveWorkspaceKey()] = restored;
    await persistDatabase();
    res.json(restored);
  });

  // PUBLIC VIEW PANEL ROUTE (Order Number / Client Name Lookup - sanitized, no internal cost/profit data)
  app.get('/api/public/bills', (req: Request, res: Response) => {
    const rawQuery = String(req.query.q || '').trim();
    if (rawQuery.length < 2) {
      res.status(400).json({
        error: 'Please enter at least 2 characters (Order / Invoice Number or Client Name).',
      });
      return;
    }

    const qLower = rawQuery.toLowerCase();
    const qDigits = rawQuery.replace(/[^\d]/g, '');

    interface PublicBillResult {
      invoice: StoredInvoice;
      settings: StoredWorkspace['settings'];
    }

    const matches: PublicBillResult[] = [];

    for (const workspace of Object.values(dbState.workspaces)) {
      if (!workspace || !Array.isArray(workspace.invoices)) continue;
      const clients = Array.isArray(workspace.clients) ? workspace.clients : [];

      for (const inv of workspace.invoices) {
        const linkedClient = clients.find((c) => c.id === inv.clientId);
        const clientName = linkedClient ? String(linkedClient.name || '') : '';
        const invNum = String(inv.invoiceNumber || '').toLowerCase();
        const custName = String(inv.customerName || '').toLowerCase();
        const trackingNum = String(inv.trackingNumber || '').toLowerCase();
        const mobileDigits = String(inv.customerMobile || '').replace(/[^\d]/g, '');

        const isMatch =
          invNum.includes(qLower) ||
          custName.includes(qLower) ||
          clientName.toLowerCase().includes(qLower) ||
          (trackingNum && trackingNum.includes(qLower)) ||
          (qDigits.length >= 4 && mobileDigits.includes(qDigits));

        if (!isMatch) continue;

        const sanitizedInvoice: StoredInvoice = {
          ...inv,
          totalPurchaseCost: 0,
          profitAmount: 0,
          notes: '',
          items: Array.isArray(inv.items)
            ? inv.items.map((item) => ({
                ...item,
                purchasePrice: 0,
                lineCost: 0,
                lineProfit: 0,
              }))
            : [],
        };

        const publicSettings: StoredWorkspace['settings'] = {
          ...createDefaultWorkspace().settings,
          ...(workspace.settings || {}),
          lowStockThreshold: 5,
        };

        matches.push({ invoice: sanitizedInvoice, settings: publicSettings });
      }
    }

    matches.sort((a, b) =>
      String(b.invoice.invoiceDate || b.invoice.createdAt).localeCompare(
        String(a.invoice.invoiceDate || a.invoice.createdAt)
      )
    );

    res.json({ results: matches.slice(0, 20) });
  });

  const injectServerProductMetaIfNeeded = async (
    html: string,
    req: Request
  ): Promise<string> => {
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    const reqHostLower = String(host || '').toLowerCase();
    const runtimeAppMode = (
      process.env.APP_MODE ||
      process.env.VITE_APP_MODE ||
      ''
    )
      .trim()
      .toLowerCase();
    const isAdminReq =
      runtimeAppMode === 'admin' ||
      reqHostLower.startsWith('admin.') ||
      String(req.query.mode || '').trim().toLowerCase() === 'admin' ||
      /^\/admin(?:\/|$)/i.test(req.path);
    if (isAdminReq) return html;

    const isLocalHost = !host || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const protoHeader = req.headers['x-forwarded-proto'];
    const rawProto = Array.isArray(protoHeader)
      ? protoHeader[0]
      : protoHeader || req.protocol || (isLocalHost ? 'http' : 'https');
    const proto = !isLocalHost ? 'https' : rawProto;
    const origin = host ? `${proto}://${host}` : 'https://glamourgalleria.top';
    const httpsOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
      ? origin
      : origin.replace(/^http:\/\//i, 'https://');

    const slugifyName = (val: string) =>
      String(val || '')
        .toLowerCase()
        .replace(/['’`]/g, '')
        .replace(/&/g, ' ')
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const clampDesc = (text: string, maxLen = 160): string => {
      const clean = String(text || '').replace(/\s+/g, ' ').trim();
      if (clean.length <= maxLen) return clean;
      const sliced = clean.slice(0, maxLen - 3).trim();
      const lastSpace = sliced.lastIndexOf(' ');
      const cutoff = lastSpace > maxLen * 0.65 ? sliced.slice(0, lastSpace) : sliced;
      return `${cutoff.replace(/[,.;:\-–—]+$/, '').trim()}...`;
    };

    const WOMEN_CAT_SET = new Set([
      "Women's Clothing", 'Saree', 'Cosmetics', 'Top', 'Kurti', 'Winter Collection',
      "Women's Jewellery", 'Cosmetics & Beauty Products', 'Perfumes & Fragrances',
      "Women's Innerwear", 'Fashion Accessories', 'Bottom Wear', 'Nightwear & Loungewear',
      'Activewear & Sportswear', 'Maternity & Nursing', 'Bridal & Ethnic Wear',
      'Skincare', 'Hair Care & Styling', 'Personal Care & Hygiene', 'Bags & Wallets',
    ]);
    const MEN_CAT_SET = new Set([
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
    const UNISEX_CAT_SET = new Set([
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
    const KNOWN_CATEGORIES = [
      "Women's Clothing", 'Saree', 'Cosmetics', 'Top', 'Kurti', 'Winter Collection',
      "Women's Jewellery", 'Cosmetics & Beauty Products', 'Perfumes & Fragrances',
      "Women's Innerwear", 'Fashion Accessories', 'Bottom Wear', 'Nightwear & Loungewear',
      'Activewear & Sportswear', 'Maternity & Nursing', 'Bridal & Ethnic Wear',
      'Skincare', 'Hair Care & Styling', 'Personal Care & Hygiene', 'Bags & Wallets',
      'Jacket', 'Sweater', 'Trouser', 'Half Pant', 'Full Pant', 'Shirts',
      'T-Shirts', 'Jeans', "Men's Ethnic / Kurta", 'Watches & Accessories',
      "Men's Perfumes & Grooming", 'Footwear', 'Sunglasses & Eyewear',
      'Bags & Backpacks', 'Caps & Hats',
    ];

    const resolveGenderSlug = (audience?: string, category?: string): 'women' | 'men' | 'unisex' => {
      const clean = String(audience || '').trim().toLowerCase();
      if (clean === 'men') return 'men';
      if (clean === 'both / unisex' || clean === 'unisex') return 'unisex';
      if (clean === 'women') return 'women';
      const cat = String(category || '').trim();
      if (WOMEN_CAT_SET.has(cat)) return 'women';
      if (MEN_CAT_SET.has(cat)) return 'men';
      if (UNISEX_CAT_SET.has(cat)) return 'unisex';
      return 'women';
    };

    const formatCategoryContext = (category?: string, gender?: string): string => {
      const cleanCat = String(category || '').trim();
      const g = String(gender || '').trim().toLowerCase();
      if (!cleanCat) {
        if (g === 'women') return "Women's Fashion";
        if (g === 'men') return "Men's Fashion";
        if (g === 'unisex' || g === 'both / unisex') return 'Unisex Lifestyle & Gifts';
        return 'Fashion & Lifestyle';
      }
      const lower = cleanCat.toLowerCase();
      if (g === 'women') {
        return lower.includes('women') || lower.includes('bridal') || lower.includes('maternity')
          ? cleanCat
          : `Women's ${cleanCat}`;
      }
      if (g === 'men') return lower.includes('men') ? cleanCat : `Men's ${cleanCat}`;
      if (g === 'unisex' || g === 'both / unisex') {
        return lower.includes('unisex') ? cleanCat : `Unisex ${cleanCat}`;
      }
      return cleanCat;
    };

    const matchCategoryName = (rawSlugOrName: string): string => {
      const clean = String(rawSlugOrName || '').trim();
      if (!clean || clean.toUpperCase() === 'ALL') return 'ALL';
      const targetSlug = slugifyName(clean);
      for (const cat of KNOWN_CATEGORIES) {
        if (cat.toLowerCase() === clean.toLowerCase() || slugifyName(cat) === targetSlug) {
          return cat;
        }
      }
      return clean.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || 'ALL';
    };

    const esc = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const safeDecode = (v: string) => {
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    };

    const queryProd = typeof req.query.product === 'string' ? req.query.product.trim() : '';
    const productPathMatch = req.path.match(/^\/product\/(.+?)\/?$/i);
    const productSegments = productPathMatch
      ? productPathMatch[1].split('/').map((s) => safeDecode(s).trim()).filter(Boolean)
      : [];
    const pathSlug = productSegments.length > 0 ? productSegments[productSegments.length - 1] : '';
    const productKey = queryProd || pathSlug;

    const stripTags = (rawHtml: string) =>
      rawHtml
        .replace(/<title[^>]*>[\s\S]*?<\/title>\s*/gi, '')
        .replace(/<meta[^>]+name=["']description["'][^>]*>\s*/gi, '')
        .replace(/<meta[^>]+name=["']robots["'][^>]*>\s*/gi, '')
        .replace(/<link[^>]+rel=["']canonical["'][^>]*>\s*/gi, '')
        .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
        .replace(/<meta[^>]+property=["']product:[^"']+["'][^>]*>\s*/gi, '')
        .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
        .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');

    const videoRegex = /\.(mp4|webm|mov|m4v|ogg|ogv|avi|mkv)(\?.*)?$/i;
    const formatSocialCloudinaryUrl = (rawUrl: string): string => {
      let url = rawUrl.trim();
      if (!url || url.startsWith('data:') || url.startsWith('blob:')) return '';
      if (url.toLowerCase().includes('/video/upload/') || videoRegex.test(url)) {
        return '';
      }
      if (url.startsWith('//')) url = `https:${url}`;
      else if (url.startsWith('/')) url = `${httpsOrigin}${url}`;
      else if (
        !/^https?:\/\//i.test(url) &&
        /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/|$)/.test(url)
      ) {
        url = `https://${url}`;
      }
      if (!/^https?:\/\//i.test(url)) return '';
      if (url.toLowerCase().startsWith('http://')) {
        url = `https://${url.slice('http://'.length)}`;
      }
      const marker = '/image/upload/';
      if (!url.includes('res.cloudinary.com/') || !url.includes(marker)) {
        return url;
      }
      const idx = url.indexOf(marker);
      const prefix = url.slice(0, idx + marker.length);
      const rest = url.slice(idx + marker.length);
      const socialTransform = 'f_jpg,q_auto:good,w_1200,h_1200,c_pad,b_white';
      const firstSlash = rest.indexOf('/');
      if (firstSlash === -1) return `${prefix}${socialTransform}/${rest}`;
      const firstSeg = rest.slice(0, firstSlash);
      const afterFirst = rest.slice(firstSlash + 1);
      if (
        !/^v\d+$/.test(firstSeg) &&
        /(^|,)(?:f_|q_|w_|h_|c_|b_|dpr_|ar_)[a-z0-9_.:-]+/i.test(firstSeg)
      ) {
        return `${prefix}${socialTransform}/${afterFirst}`;
      }
      return `${prefix}${socialTransform}/${rest}`;
    };

    const workspace = getActiveWorkspace();
    const storeLogoFallback =
      formatSocialCloudinaryUrl(String(workspace.settings?.logoDataUrl || '')) ||
      `${httpsOrigin}/pwa-512x512.png`;

    if (!productKey) {
      // Check category / gender / home view SSR meta tags
      const shopMatch = req.path.match(/^\/shop\/(.+?)\/?$/i);
      let gender: 'ALL' | 'women' | 'men' | 'unisex' = 'ALL';
      let category = 'ALL';
      const subCategory =
        typeof req.query.sub === 'string' && req.query.sub.trim() ? req.query.sub.trim() : 'ALL';

      if (shopMatch) {
        const segs = shopMatch[1].split('/').map((s) => safeDecode(s).trim()).filter(Boolean);
        if (segs.length >= 1) {
          const first = segs[0].toLowerCase();
          if (first === 'category' && segs[1]) {
            category = matchCategoryName(segs[1]);
          } else if (first === 'women' || first === 'men' || first === 'unisex') {
            gender = first;
            if (segs[1]) category = matchCategoryName(segs[1]);
          } else {
            category = matchCategoryName(segs[0]);
          }
        }
      } else {
        const qGender = typeof req.query.gender === 'string' ? req.query.gender.trim().toLowerCase() : '';
        const qCat = typeof req.query.category === 'string' ? req.query.category.trim() : '';
        if (qGender === 'women' || qGender === 'men' || qGender === 'unisex') gender = qGender;
        if (qCat) category = matchCategoryName(qCat);
      }

      if (gender !== 'ALL' || category !== 'ALL') {
        let browsePath = '/';
        if (gender !== 'ALL' && category !== 'ALL') {
          browsePath = `/shop/${gender}/${slugifyName(category)}`;
        } else if (gender !== 'ALL') {
          browsePath = `/shop/${gender}`;
        } else {
          browsePath = `/shop/category/${slugifyName(category)}`;
        }
        if (category !== 'ALL' && subCategory !== 'ALL') {
          browsePath = `${browsePath}?sub=${encodeURIComponent(subCategory)}`;
        }
        const canonical = `${httpsOrigin}${browsePath}`;
        let contextTitle = 'Shop Collection';
        let descTarget = 'trending fashion & lifestyle products';
        if (category !== 'ALL') {
          const baseCat = gender !== 'ALL' ? formatCategoryContext(category, gender) : category;
          contextTitle = subCategory !== 'ALL' ? `${subCategory} - ${baseCat}` : baseCat;
          descTarget = subCategory !== 'ALL' ? `${subCategory} in ${baseCat}` : `${baseCat} styles`;
        } else if (gender === 'women') {
          contextTitle = "Women's Fashion, Ethnic Wear & Beauty";
          descTarget = "Women's sarees, kurtis, tops, jewellery & cosmetics";
        } else if (gender === 'men') {
          contextTitle = "Men's Fashion, Shirts & Accessories";
          descTarget = "Men's shirts, t-shirts, trousers, jackets & watches";
        } else if (gender === 'unisex') {
          contextTitle = 'Unisex Accessories, Perfumes & Gifts';
          descTarget = 'Unisex perfumes, sunglasses, bags & skincare';
        }
        const pageTitle = `${contextTitle} | Glamour Galleria`;
        const pageDesc = clampDesc(
          `Explore ${descTarget} online at Glamour Galleria. Trendy quality fashion, affordable prices & fast doorstep delivery.`,
          160
        );
        const ldJson = JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: pageTitle,
          description: pageDesc,
          url: canonical,
          isPartOf: { '@type': 'WebSite', name: 'Glamour Galleria', url: `${httpsOrigin}/` },
        }).replace(/</g, '\\u003c');

        const metaTags = [
          `<title>${esc(pageTitle)}</title>`,
          `<meta name="robots" content="index, follow" />`,
          `<meta name="description" content="${esc(pageDesc)}" />`,
          `<link rel="canonical" href="${esc(canonical)}" />`,
          `<meta property="og:locale" content="en_IN" />`,
          `<meta property="og:site_name" content="Glamour Galleria" />`,
          `<meta property="og:title" content="${esc(pageTitle)}" />`,
          `<meta property="og:description" content="${esc(pageDesc)}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:url" content="${esc(canonical)}" />`,
          `<meta property="og:image" content="${esc(storeLogoFallback)}" />`,
          `<meta property="og:image:secure_url" content="${esc(storeLogoFallback)}" />`,
          `<meta property="og:image:alt" content="${esc(pageTitle)}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:url" content="${esc(canonical)}" />`,
          `<meta name="twitter:title" content="${esc(pageTitle)}" />`,
          `<meta name="twitter:description" content="${esc(pageDesc)}" />`,
          `<meta name="twitter:image" content="${esc(storeLogoFallback)}" />`,
          `<script id="gg-seo-jsonld" type="application/ld+json">${ldJson}</script>`,
        ].join('\n    ');
        return stripTags(html).replace('<head>', `<head>\n    ${metaTags}`);
      }

      // Home canonical & Store JSON-LD
      const homeDesc =
        "Shop Women's sarees, kurtis, jewellery, Men's apparel & Unisex perfumes at Glamour Galleria. Great prices, quality styles & fast delivery.";
      const homeTitle = 'Glamour Galleria - Online Shopping';
      const homeCanonical = `${httpsOrigin}/`;
      const homeLd = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Store',
        name: 'Glamour Galleria',
        url: homeCanonical,
        description: homeDesc,
        priceRange: '₹₹',
      }).replace(/</g, '\\u003c');
      const homeTags = [
        `<title>${esc(homeTitle)}</title>`,
        `<meta name="robots" content="index, follow" />`,
        `<meta name="description" content="${esc(homeDesc)}" />`,
        `<link rel="canonical" href="${esc(homeCanonical)}" />`,
        `<meta property="og:locale" content="en_IN" />`,
        `<meta property="og:site_name" content="Glamour Galleria" />`,
        `<meta property="og:title" content="${esc(homeTitle)}" />`,
        `<meta property="og:description" content="${esc(homeDesc)}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:url" content="${esc(homeCanonical)}" />`,
        `<meta property="og:image" content="${esc(storeLogoFallback)}" />`,
        `<meta property="og:image:secure_url" content="${esc(storeLogoFallback)}" />`,
        `<meta property="og:image:alt" content="${esc(homeTitle)}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:url" content="${esc(homeCanonical)}" />`,
        `<meta name="twitter:title" content="${esc(homeTitle)}" />`,
        `<meta name="twitter:description" content="${esc(homeDesc)}" />`,
        `<meta name="twitter:image" content="${esc(storeLogoFallback)}" />`,
        `<script id="gg-seo-jsonld" type="application/ld+json">${homeLd}</script>`,
      ].join('\n    ');
      return stripTags(html).replace('<head>', `<head>\n    ${homeTags}`);
    }

    const pickAllHttpImgs = (record: Record<string, unknown>, idFallback?: string): string[] => {
      const candidates: string[] = [];
      const seenRaw = new Set<string>();
      const pushStr = (s: string) => {
        const t = s.trim();
        if (!t || seenRaw.has(t)) return;
        if (t.toLowerCase().includes('/video/upload/') || videoRegex.test(t) || t.startsWith('data:video/') || t.startsWith('blob:')) return;
        seenRaw.add(t);
        candidates.push(t);
      };
      const pushEntry = (entry: unknown) => {
        if (typeof entry === 'string') {
          pushStr(entry);
        } else if (entry && typeof entry === 'object') {
          const obj = entry as Record<string, unknown>;
          if (String(obj.resourceType || obj.type || '').toLowerCase() === 'video') return;
          for (const k of ['secureUrl', 'secure_url', 'url', 'src', 'imageUrl', 'image']) {
            if (typeof obj[k] === 'string' && String(obj[k]).trim()) {
              pushStr(String(obj[k]));
              break;
            }
          }
        }
      };
      for (const arrKey of ['imageDataUrls', 'images', 'photos', 'mediaRecords']) {
        if (Array.isArray(record[arrKey])) {
          for (const item of record[arrKey] as unknown[]) pushEntry(item);
        }
      }
      for (const singleKey of ['imageDataUrl', 'imageUrl', 'image', 'thumbnail', 'coverImage', 'photo']) {
        if (record[singleKey]) pushEntry(record[singleKey]);
      }

      const pid = String(idFallback || record.id || '').trim();
      const out: string[] = [];
      const seenOut = new Set<string>();
      for (let idx = 0; idx < candidates.length && out.length < 8; idx += 1) {
        const c = candidates[idx];
        const formatted = formatSocialCloudinaryUrl(c);
        if (formatted) {
          if (!seenOut.has(formatted)) {
            seenOut.add(formatted);
            out.push(formatted);
          }
          continue;
        }
        if (pid && /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(c)) {
          const proxy = `${httpsOrigin}/api/product-image?id=${encodeURIComponent(pid)}${idx > 0 ? `&idx=${idx}` : ''}`;
          if (!seenOut.has(proxy)) {
            seenOut.add(proxy);
            out.push(proxy);
          }
        }
      }
      return out;
    };

    const sepIdx = productKey.indexOf('--');
    const extractedId = sepIdx !== -1 ? productKey.slice(sepIdx + 2).trim() : '';
    const extractedSlug =
      sepIdx !== -1 ? slugifyName(productKey.slice(0, sepIdx)) : slugifyName(productKey);
    const lookupKey = extractedId || productKey;
    const cleanKey = lookupKey.startsWith('cat-') ? lookupKey.slice(4).trim() : lookupKey;
    const targetLower = lookupKey.toLowerCase();
    const strippedLower = cleanKey.toLowerCase();
    const targetSlug = extractedSlug;

    let matchedId = '';
    let matchedName = '';
    let matchedCategory = "Women's Clothing";
    let matchedAudience = '';
    let matchedDesc = '';
    let matchedPrice = 0;
    let matchedStockQty: number | undefined = undefined;
    let matchedImgs: string[] = [];

    const localProd = workspace.products.find((p) => {
      const pid = String(p.id || '').toLowerCase();
      const pName = String(p.name || '');
      return (
        pid === targetLower ||
        `cat-${pid}` === targetLower ||
        pid === strippedLower ||
        (Boolean(targetSlug) && slugifyName(pName) === targetSlug)
      );
    }) as Record<string, unknown> | undefined;

    if (localProd) {
      const rawPid = String(localProd.id || cleanKey).trim();
      matchedId = /^cat-/i.test(rawPid) ? rawPid : `cat-${rawPid}`;
      matchedName = String(localProd.name || '');
      matchedCategory = String(localProd.category || "Women's Clothing");
      matchedAudience = String(localProd.audience || '');
      matchedDesc = String(localProd.description || '');
      matchedPrice = Number(localProd.sellingPrice ?? localProd.price ?? 0);
      if (localProd.stockQty !== undefined && localProd.stockQty !== null && localProd.stockQty !== '') {
        const sq = Number(localProd.stockQty);
        if (Number.isFinite(sq)) matchedStockQty = sq;
      }
      matchedImgs = pickAllHttpImgs(localProd, matchedId);
    } else {
      const settingsRecord = (workspace.settings || {}) as Record<string, unknown>;
      const viewPanel =
        settingsRecord.viewPanel && typeof settingsRecord.viewPanel === 'object'
          ? (settingsRecord.viewPanel as Record<string, unknown>)
          : undefined;
      const shopping =
        viewPanel?.shopping && typeof viewPanel.shopping === 'object'
          ? (viewPanel.shopping as Record<string, unknown>)
          : undefined;
      const customItems = Array.isArray(shopping?.items)
        ? (shopping.items as Array<Record<string, unknown>>)
        : [];
      const customMatch = customItems.find((item) => {
        const iid = String(item.id || '').toLowerCase();
        const iname = String(item.name || '');
        return (
          iid === targetLower ||
          iid === strippedLower ||
          (Boolean(targetSlug) && slugifyName(iname) === targetSlug)
        );
      });
      if (customMatch) {
        matchedId = String(customMatch.id || lookupKey).trim();
        matchedName = String(customMatch.name || '');
        matchedCategory = String(customMatch.category || "Women's Clothing");
        matchedAudience = String(customMatch.audience || '');
        matchedDesc = String(customMatch.description || '');
        matchedPrice = Number(customMatch.sellingPrice ?? customMatch.price ?? 0);
        if (customMatch.stockQty !== undefined && customMatch.stockQty !== null && customMatch.stockQty !== '') {
          const sq = Number(customMatch.stockQty);
          if (Number.isFinite(sq)) matchedStockQty = sq;
        }
        matchedImgs = pickAllHttpImgs(customMatch, matchedId);
      }
    }

    if (!matchedName && /^[a-zA-Z0-9_-]{1,128}$/.test(cleanKey)) {
      try {
        const resp = await fetch(
          `https://firestore.googleapis.com/v1/projects/rahul-bill/databases/(default)/documents/products/${encodeURIComponent(cleanKey)}`
        );
        if (resp.ok) {
          const data = (await resp.json()) as {
            fields?: Record<string, { stringValue?: string; doubleValue?: number; integerValue?: string; arrayValue?: { values?: Array<{ stringValue?: string }> } }>;
          };
          const fields = data.fields || {};
          const sellerId = String(fields.sellerId?.stringValue || '').trim();
          const sellerStatus = String(fields.sellerApprovalStatus?.stringValue || '')
            .trim()
            .toLowerCase();
          if (
            !sellerId ||
            sellerId.toLowerCase() === 'admin' ||
            !sellerStatus ||
            sellerStatus === 'approved'
          ) {
            const rawDocId = String(fields.id?.stringValue || cleanKey).trim();
            matchedId = /^cat-/i.test(rawDocId) ? rawDocId : `cat-${rawDocId}`;
            matchedName = fields.name?.stringValue || '';
            matchedCategory = fields.category?.stringValue || "Women's Clothing";
            matchedAudience = fields.audience?.stringValue || '';
            matchedDesc = fields.description?.stringValue || '';
            matchedPrice = Number(
              fields.sellingPrice?.doubleValue ??
                fields.sellingPrice?.integerValue ??
                fields.price?.doubleValue ??
                fields.price?.integerValue ??
                0
            );
            const rawStock = fields.stockQty?.integerValue ?? fields.stockQty?.doubleValue;
            if (rawStock !== undefined && rawStock !== null && rawStock !== '') {
              const sq = Number(rawStock);
              if (Number.isFinite(sq)) matchedStockQty = sq;
            }
            const arrUrls = [
              ...(fields.imageDataUrls?.arrayValue?.values || []),
              ...(fields.images?.arrayValue?.values || []),
            ].map((v) => String(v.stringValue || ''));
            const singleCandidates = [
              String(fields.imageDataUrl?.stringValue || ''),
              String(fields.imageUrl?.stringValue || ''),
              String(fields.image?.stringValue || ''),
              String(fields.thumbnail?.stringValue || ''),
            ];
            const seenRaw = new Set<string>();
            const allRaw: string[] = [];
            for (const c of [...arrUrls, ...singleCandidates]) {
              const t = c.trim();
              if (!t || seenRaw.has(t)) continue;
              if (t.toLowerCase().includes('/video/upload/') || videoRegex.test(t) || t.startsWith('data:video/') || t.startsWith('blob:')) continue;
              seenRaw.add(t);
              allRaw.push(t);
            }
            const seenOut = new Set<string>();
            for (let idx = 0; idx < allRaw.length && matchedImgs.length < 8; idx += 1) {
              const candidate = allRaw[idx];
              const formatted = formatSocialCloudinaryUrl(candidate);
              if (formatted) {
                if (!seenOut.has(formatted)) {
                  seenOut.add(formatted);
                  matchedImgs.push(formatted);
                }
              } else if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(candidate)) {
                const proxy = `${httpsOrigin}/api/product-image?id=${encodeURIComponent(matchedId)}${idx > 0 ? `&idx=${idx}` : ''}`;
                if (!seenOut.has(proxy)) {
                  seenOut.add(proxy);
                  matchedImgs.push(proxy);
                }
              }
            }
          }
        }
      } catch {
        // non-blocking fallback
      }
    }

    if (!matchedName) return html;

    const genderSlug = resolveGenderSlug(matchedAudience, matchedCategory);
    const categoryContext = formatCategoryContext(matchedCategory, genderSlug);
    const cleanDesc = matchedDesc.replace(/\s+/g, ' ').trim();
    const hasPrice = Number.isFinite(matchedPrice) && matchedPrice > 0;
    const formattedPrice = hasPrice
      ? `₹${new Intl.NumberFormat('en-IN', {
          maximumFractionDigits: matchedPrice % 1 === 0 ? 0 : 2,
        }).format(matchedPrice)}`
      : '';
    const inStock = matchedStockQty === undefined || matchedStockQty > 0;
    const stockPhrase = inStock ? 'In stock' : 'Currently out of stock';
    const availabilitySchema = inStock
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock';
    const availabilityOg = inStock ? 'in stock' : 'out of stock';

    const finalDesc = clampDesc(
      cleanDesc
        ? `${matchedName} (${categoryContext}${formattedPrice ? `, ${formattedPrice}` : ''}) at Glamour Galleria. ${stockPhrase}. ${cleanDesc}`
        : `Buy ${matchedName} in ${categoryContext}${formattedPrice ? ` for ${formattedPrice}` : ''} at Glamour Galleria. ${stockPhrase} with pan-India delivery & easy ordering.`,
      160
    );

    const baseLabel = categoryContext ? `${matchedName} - ${categoryContext}` : matchedName;
    const fullWithPrice = formattedPrice ? `${baseLabel} (${formattedPrice})` : baseLabel;
    const pageTitle =
      fullWithPrice.length <= 68
        ? `${fullWithPrice} | Glamour Galleria`
        : formattedPrice && `${matchedName} (${formattedPrice})`.length <= 68
          ? `${matchedName} (${formattedPrice}) | Glamour Galleria`
          : `${matchedName} | Glamour Galleria`;
    const ogTitle = formattedPrice ? `${matchedName} (${formattedPrice})` : matchedName;

    const finalImgList = matchedImgs.length > 0 ? matchedImgs : [storeLogoFallback];
    const finalImg = finalImgList[0];
    const detectMime = (u: string) => {
      const l = u.toLowerCase();
      return l.includes('/f_jpg') || l.includes(',f_jpg') || /\.jpe?g(\?|$)/i.test(l)
        ? 'image/jpeg'
        : /\.png(\?|$)/i.test(l)
          ? 'image/png'
          : '';
    };
    const buildImgMeta = (u: string, includeAlt: boolean): string[] => {
      const l = u.toLowerCase();
      const mime = detectMime(u);
      const is1200 = l.includes('w_1200,h_1200,c_pad');
      const is800 = l.includes('w_800,h_800,c_pad');
      return [
        `<meta property="og:image" content="${esc(u)}" />`,
        `<meta property="og:image:secure_url" content="${esc(u)}" />`,
        ...(mime ? [`<meta property="og:image:type" content="${esc(mime)}" />`] : []),
        ...(is1200
          ? [
              `<meta property="og:image:width" content="1200" />`,
              `<meta property="og:image:height" content="1200" />`,
            ]
          : is800
            ? [
                `<meta property="og:image:width" content="800" />`,
                `<meta property="og:image:height" content="800" />`,
              ]
            : []),
        ...(includeAlt ? [`<meta property="og:image:alt" content="${esc(ogTitle)}" />`] : []),
      ];
    };

    const canonicalSlugSegment = `${slugifyName(matchedName) || 'product'}--${matchedId || lookupKey}`;
    const canonical = `${httpsOrigin}/product/${encodeURIComponent(genderSlug)}/${encodeURIComponent(slugifyName(matchedCategory) || 'collection')}/${encodeURIComponent(canonicalSlugSegment)}`;

    const productLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: matchedName,
      image: finalImgList,
      description: finalDesc,
      sku: matchedId || lookupKey,
      productID: matchedId || lookupKey,
      category: categoryContext,
      brand: { '@type': 'Brand', name: 'Glamour Galleria' },
      offers: {
        '@type': 'Offer',
        url: canonical,
        priceCurrency: 'INR',
        ...(hasPrice ? { price: matchedPrice.toFixed(2) } : {}),
        itemCondition: 'https://schema.org/NewCondition',
        availability: availabilitySchema,
      },
    }).replace(/</g, '\\u003c');

    const metaTags = [
      `<title>${esc(pageTitle)}</title>`,
      `<meta name="robots" content="index, follow" />`,
      `<meta name="description" content="${esc(finalDesc)}" />`,
      `<link rel="canonical" href="${esc(canonical)}" />`,
      `<meta property="og:locale" content="en_IN" />`,
      `<meta property="og:site_name" content="Glamour Galleria" />`,
      `<meta property="og:title" content="${esc(ogTitle)}" />`,
      `<meta property="og:description" content="${esc(finalDesc)}" />`,
      `<meta property="og:type" content="product" />`,
      `<meta property="og:url" content="${esc(canonical)}" />`,
      ...(hasPrice
        ? [
            `<meta property="product:price:amount" content="${matchedPrice.toFixed(2)}" />`,
            `<meta property="product:price:currency" content="INR" />`,
            `<meta property="product:availability" content="${availabilityOg}" />`,
          ]
        : [`<meta property="product:availability" content="${availabilityOg}" />`]),
      ...buildImgMeta(finalImg, true),
      ...finalImgList.slice(1).flatMap((u) => buildImgMeta(u, false)),
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:url" content="${esc(canonical)}" />`,
      `<meta name="twitter:title" content="${esc(ogTitle)}" />`,
      `<meta name="twitter:description" content="${esc(finalDesc)}" />`,
      `<meta name="twitter:image" content="${esc(finalImg)}" />`,
      `<meta name="twitter:image:alt" content="${esc(ogTitle)}" />`,
      `<script id="gg-seo-jsonld" type="application/ld+json">${productLd}</script>`,
    ].join('\n    ');
    return stripTags(html).replace('<head>', `<head>\n    ${metaTags}`);
  };

  // App installer download handler (serves .apk from public/downloads or dist/downloads safely)
  const PUBLIC_DOWNLOADS_DIR = path.resolve(__dirname, 'public', 'downloads');
  const DIST_DOWNLOADS_DIR = path.resolve(DIST_DIR, 'downloads');

  app.get('/downloads/:filename', (req: Request, res: Response) => {
    const requestedName = path.basename(String(req.params.filename || '').trim());
    if (!/^[a-zA-Z0-9._-]+\.apk$/i.test(requestedName)) {
      res.status(400).json({ error: 'Invalid installer filename.' });
      return;
    }

    const candidates = [
      { base: PUBLIC_DOWNLOADS_DIR, file: path.resolve(PUBLIC_DOWNLOADS_DIR, requestedName) },
      { base: DIST_DOWNLOADS_DIR, file: path.resolve(DIST_DOWNLOADS_DIR, requestedName) },
    ];

    for (const candidate of candidates) {
      if (
        candidate.file.startsWith(candidate.base + path.sep) &&
        fs.existsSync(candidate.file) &&
        fs.statSync(candidate.file).isFile()
      ) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.download(candidate.file, requestedName);
        return;
      }
    }

    res.status(404).json({
      error: 'App installer APK file has not been uploaded to /public/downloads yet.',
    });
  });

  app.get('/robots.txt', (_req: Request, res: Response) => {
    const fallbackRobots =
      'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /*mode=admin*\n\nSitemap: https://glamourgalleria.top/sitemap.xml\n';
    const candidates = [
      path.resolve(__dirname, 'public', 'robots.txt'),
      path.resolve(DIST_DIR, 'robots.txt'),
    ];
    let body = fallbackRobots;
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        body = fs.readFileSync(candidate, 'utf8');
        break;
      }
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(body);
  });

  app.get('/sitemap.xml', async (_req: Request, res: Response) => {
    const STOREFRONT_BASE_URL = 'https://glamourgalleria.top';
    const FIREBASE_PROJECT_ID =
      (
        process.env.VITE_FIREBASE_PROJECT_ID ||
        process.env.FIREBASE_PROJECT_ID ||
        'rahul-bill'
      ).trim() || 'rahul-bill';

    const WOMEN_CATS = new Set([
      "Women's Clothing", 'Saree', 'Cosmetics', 'Top', 'Kurti', 'Winter Collection',
      "Women's Jewellery", 'Cosmetics & Beauty Products', 'Perfumes & Fragrances',
      "Women's Innerwear", 'Fashion Accessories', 'Bottom Wear', 'Nightwear & Loungewear',
      'Activewear & Sportswear', 'Maternity & Nursing', 'Bridal & Ethnic Wear',
      'Skincare', 'Hair Care & Styling', 'Personal Care & Hygiene', 'Bags & Wallets',
    ]);
    const MEN_CATS = new Set([
      'Winter Collection', 'Jacket', 'Sweater', 'Trouser', 'Half Pant', 'Full Pant',
      'Shirts', 'T-Shirts', 'Jeans', "Men's Ethnic / Kurta", 'Watches & Accessories',
      "Men's Perfumes & Grooming", 'Footwear',
    ]);
    const UNISEX_CATS = new Set([
      'Perfumes & Fragrances', 'Sunglasses & Eyewear', 'Bags & Backpacks', 'Caps & Hats',
      'Watches & Accessories', 'Footwear', 'Winter Collection', 'Activewear & Sportswear', 'Skincare',
    ]);

    const escapeXml = (value: string): string =>
      String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const slugify = (value: string): string =>
      String(value || '')
        .toLowerCase()
        .replace(/['’`]/g, '')
        .replace(/&/g, ' ')
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const resolveGenderSlug = (audience?: string, category?: string): 'women' | 'men' | 'unisex' => {
      const clean = String(audience || '').trim().toLowerCase();
      if (clean === 'men') return 'men';
      if (clean === 'both / unisex' || clean === 'unisex') return 'unisex';
      if (clean === 'women') return 'women';
      const cat = String(category || '').trim();
      if (WOMEN_CATS.has(cat)) return 'women';
      if (MEN_CATS.has(cat)) return 'men';
      if (UNISEX_CATS.has(cat)) return 'unisex';
      return 'women';
    };

    const readStrField = (fields: Record<string, unknown>, key: string): string => {
      const entry = fields[key];
      if (!entry || typeof entry !== 'object') return '';
      const obj = entry as Record<string, unknown>;
      if (typeof obj.stringValue === 'string') return obj.stringValue.trim();
      if (typeof obj.timestampValue === 'string') return obj.timestampValue.trim();
      return '';
    };

    const decodeFsVal = (val: unknown): unknown => {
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
        return Array.isArray(arr) ? arr.map(decodeFsVal) : [];
      }
      if ('mapValue' in v) {
        const f = (v.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields || {};
        const out: Record<string, unknown> = {};
        for (const [k, fv] of Object.entries(f)) out[k] = decodeFsVal(fv);
        return out;
      }
      return undefined;
    };

    const toDateOnly = (raw?: string): string => {
      const clean = String(raw || '').trim();
      if (!clean) return '';
      const m = clean.match(/^(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
      const parsed = Date.parse(clean);
      return Number.isNaN(parsed) ? '' : new Date(parsed).toISOString().slice(0, 10);
    };

    const todayIso = new Date().toISOString().slice(0, 10);
    const homeEntry = {
      loc: `${STOREFRONT_BASE_URL}/`,
      lastmod: todayIso,
      changefreq: 'daily',
      priority: '1.0',
    };
    const genderEntries = [
      { loc: `${STOREFRONT_BASE_URL}/shop/women`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
      { loc: `${STOREFRONT_BASE_URL}/shop/men`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
      { loc: `${STOREFRONT_BASE_URL}/shop/unisex`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
    ];
    const categoryEntries: Array<{ loc: string; lastmod?: string; changefreq: string; priority: string }> = [];
    const productEntries: Array<{ loc: string; lastmod?: string; changefreq: string; priority: string }> = [];

    try {
      const seenCategories = new Set<string>();
      const seenProducts = new Set<string>();

      const registerCat = (gSlug: 'women' | 'men' | 'unisex', cat: string, lastmod?: string) => {
        const cSlug = slugify(cat);
        if (!cSlug) return;
        const gCatUrl = `${STOREFRONT_BASE_URL}/shop/${encodeURIComponent(gSlug)}/${encodeURIComponent(cSlug)}`;
        if (!seenCategories.has(gCatUrl)) {
          seenCategories.add(gCatUrl);
          categoryEntries.push({ loc: gCatUrl, lastmod: lastmod || todayIso, changefreq: 'daily', priority: '0.85' });
        }
        const catUrl = `${STOREFRONT_BASE_URL}/shop/category/${encodeURIComponent(cSlug)}`;
        if (!seenCategories.has(catUrl)) {
          seenCategories.add(catUrl);
          categoryEntries.push({ loc: catUrl, lastmod: lastmod || todayIso, changefreq: 'daily', priority: '0.85' });
        }
      };

      const settingsController = new AbortController();
      const settingsTimeout = setTimeout(() => settingsController.abort(), 5000);
      const settingsData = (await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/business`,
        { headers: { Accept: 'application/json' }, signal: settingsController.signal }
      )
        .then(async (r) => (r.ok ? await r.json() : null))
        .catch(() => null)
        .finally(() => clearTimeout(settingsTimeout))) as {
        fields?: Record<string, unknown>;
        updateTime?: string;
      } | null;

      let includeCatalogProducts = true;
      if (settingsData?.fields) {
        const viewPanel = decodeFsVal(settingsData.fields.viewPanel) as Record<string, unknown> | undefined;
        const shopping = viewPanel?.shopping as Record<string, unknown> | undefined;
        if (shopping && shopping.includeCatalogProducts === false) {
          includeCatalogProducts = false;
        }
        const customItems = Array.isArray(shopping?.items) ? shopping.items : [];
        for (const rawItem of customItems) {
          if (!rawItem || typeof rawItem !== 'object') continue;
          const item = rawItem as Record<string, unknown>;
          const sid = String(item.sellerId || '').trim();
          const appr = String(item.sellerApprovalStatus || '').trim().toLowerCase();
          if (sid && sid.toLowerCase() !== 'admin' && appr && appr !== 'approved') continue;
          const itemId = String(item.id || '').trim();
          const itemName = String(item.name || '').trim();
          if (!itemId || !itemName) continue;
          const itemCat = String(item.category || '').trim() || "Women's Clothing";
          const itemAudience = String(item.audience || '').trim();
          const gSlug = resolveGenderSlug(itemAudience, itemCat);
          const lastmod = toDateOnly(settingsData.updateTime) || todayIso;
          registerCat(gSlug, itemCat, lastmod);
          const loc = `${STOREFRONT_BASE_URL}/product/${encodeURIComponent(gSlug)}/${encodeURIComponent(slugify(itemCat) || 'collection')}/${encodeURIComponent(`${slugify(itemName) || 'product'}--${itemId}`)}`;
          if (!seenProducts.has(loc)) {
            seenProducts.add(loc);
            productEntries.push({ loc, lastmod, changefreq: 'daily', priority: '0.8' });
          }
        }
      }

      if (includeCatalogProducts) {
        let pageToken = '';
        for (let page = 0; page < 10; page += 1) {
          const queryPath = pageToken
            ? `products?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
            : 'products?pageSize=300';
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 5000);
          let resp: globalThis.Response;
          try {
            resp = await fetch(
              `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${queryPath}`,
              { headers: { Accept: 'application/json' }, signal: controller.signal }
            );
          } finally {
            clearTimeout(timeout);
          }
          if (!resp.ok) break;
          const data = (await resp.json()) as {
            documents?: Array<{
              name?: string;
              updateTime?: string;
              fields?: Record<string, unknown>;
            }>;
            nextPageToken?: string;
          };
          const docs = Array.isArray(data.documents) ? data.documents : [];
          for (const d of docs) {
            if (!d || typeof d !== 'object') continue;
            const fields = d.fields && typeof d.fields === 'object' ? d.fields : {};
            const sellerId = readStrField(fields, 'sellerId');
            const approval = readStrField(fields, 'sellerApprovalStatus').toLowerCase();
            if (sellerId && sellerId.toLowerCase() !== 'admin' && approval && approval !== 'approved') {
              continue;
            }
            const docNameId =
              typeof d.name === 'string' ? d.name.split('/').pop() || '' : '';
            const rawId = (readStrField(fields, 'id') || docNameId).trim();
            if (!rawId) continue;
            const name = readStrField(fields, 'name') || 'Product';
            const category = readStrField(fields, 'category') || "Women's Clothing";
            const audience = readStrField(fields, 'audience');
            const gSlug = resolveGenderSlug(audience, category);
            const storefrontId = /^cat-/i.test(rawId) ? rawId : `cat-${rawId}`;
            const lastmod =
              toDateOnly(readStrField(fields, 'updatedAt')) ||
              toDateOnly(readStrField(fields, 'createdAt')) ||
              toDateOnly(d.updateTime);

            registerCat(gSlug, category, lastmod);
            const loc = `${STOREFRONT_BASE_URL}/product/${encodeURIComponent(gSlug)}/${encodeURIComponent(slugify(category) || 'collection')}/${encodeURIComponent(`${slugify(name) || 'product'}--${storefrontId}`)}`;
            if (seenProducts.has(loc)) continue;
            seenProducts.add(loc);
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
    } catch {
      // Safely fall back to base storefront URLs
    }

    const entries = [homeEntry, ...genderEntries, ...categoryEntries, ...productEntries];
    const xmlLines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...entries.flatMap((entry) => [
        '  <url>',
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        ...(entry.lastmod ? [`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`] : []),
        `    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`,
        `    <priority>${escapeXml(entry.priority)}</priority>`,
        '  </url>',
      ]),
      '</urlset>',
      '',
    ];

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(xmlLines.join('\n'));
  });

  const isDev = process.env.NODE_ENV === 'development' || !fs.existsSync(DIST_INDEX);
  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR, { index: false }));
    app.get('*', async (req: Request, res: Response) => {
      const runtimeAppMode = (
        process.env.APP_MODE ||
        process.env.VITE_APP_MODE ||
        ''
      )
        .trim()
        .toLowerCase();
      let html = fs.readFileSync(DIST_INDEX, 'utf8');
      html = await injectServerProductMetaIfNeeded(html, req);
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
      if (runtimeAppMode === 'admin' || reqHost.startsWith('admin.')) {
        html = html
          .replace('href="/manifest.json"', 'href="/manifest-admin.json"')
          .replace(
            '<meta name="apple-mobile-web-app-title" content="Glamour" />',
            '<meta name="apple-mobile-web-app-title" content="GG Admin" />'
          )
          .replace(
            /<title[^>]*>[\s\S]*?<\/title>/i,
            '<title>GG Admin Panel - Glamour Galleria</title>\n    <meta name="robots" content="noindex, nofollow" />'
          );
      }
      if (runtimeAppMode === 'admin' || runtimeAppMode === 'customer') {
        html = html.replace(
          '</head>',
          `<script>window.__APP_MODE__=${JSON.stringify(runtimeAppMode)};</script></head>`
        );
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Glamour Galleria server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
