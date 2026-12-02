import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const ADMIN_OTP_EMAIL = 'rahulhaldar.in@gmail.com';

const ALLOWED_OTP_PURPOSES = new Set([
  'customer_register',
  'seller_register',
  'customer_forgot_password',
  'seller_forgot_password',
  'admin_login',
]);

const ALLOWED_CORS_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'https://admin.glamourgalleria.top',
  'https://glamourgalleria.top',
  'https://ggadminpanel-jade.vercel.app',
  'https://glamour-galleria.vercel.app',
]);

function applyCorsHeaders(req: VercelRequest, res: VercelResponse): void {
  const originHeader = req.headers.origin;
  const origin = typeof originHeader === 'string' ? originHeader.trim() : '';
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function getSigningSecret(): Buffer | null {
  const secretSource = process.env.OTP_SECRET || process.env.SMTP_PASS || '';
  if (!secretSource) return null;
  return crypto.createHash('sha256').update(secretSource).digest();
}

function verifyOtpChallenge(token: string): {
  otpId: string;
  email: string;
  purpose: string;
  salt: string;
  otpHash: string;
  expiresAtMs: number;
} | null {
  const secret = getSigningSecret();
  if (!secret) return null;
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [encoded, sigHex] = parts;
  const expectedHex = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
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
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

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

  const expiryMinutes = purpose === 'customer_forgot_password' ? 10 : 5;
  if (Date.now() > challenge.expiresAtMs) {
    res.status(400).json({
      verified: false,
      expired: true,
      error: `This OTP has expired (${expiryMinutes}-minute limit). Please resend a new OTP.`,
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
    res.status(400).json({
      verified: false,
      error: 'Incorrect 6-digit OTP code. Please check your email and try again.',
    });
    return;
  }

  res.json({ verified: true, otpId, email: targetEmail, purpose });
}
