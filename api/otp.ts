import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import nodemailer from 'nodemailer';

const ADMIN_OTP_EMAIL = 'rahulhaldar.in@gmail.com';
const OTP_EXPIRY_MS = 5 * 60 * 1000;
const CUSTOMER_RECOVERY_OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;

const OTP_MAX_VERIFY_ATTEMPTS = 5;

const ALLOWED_OTP_PURPOSES = new Set([
  'customer_register',
  'seller_register',
  'customer_forgot_password',
  'seller_forgot_password',
  'admin_login',
  'gg_kyc_verify',
  'gg_phone_login',
]);

const ALLOWED_CORS_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'https://message.glamourgalleria.top',
  'https://ge.glamourgalleria.top',
  'https://admin.glamourgalleria.top',
  'https://glamourgalleria.top',
  'https://ggadminpanel-jade.vercel.app',
  'https://glamour-galleria.vercel.app',
]);

const otpCooldownMap = new Map<string, number>();
const otpVerifyAttemptsMap = new Map<string, number>();

function isAllowedCorsOrigin(origin: string): boolean {
  if (!origin) return false;
  if (ALLOWED_CORS_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol === 'https:' &&
      (host.endsWith('.glamourgalleria.top') ||
        host === 'glamourgalleria.top' ||
        host.endsWith('.vercel.app') ||
        host.endsWith('.run.app'))
    ) {
      return true;
    }
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === 'localhost' || host === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function applyCorsHeaders(req: VercelRequest, res: VercelResponse): void {
  const originHeader = req.headers.origin;
  const origin = typeof originHeader === 'string' ? originHeader.trim() : '';
  if (isAllowedCorsOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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

function resolveOtpAction(req: VercelRequest, body: Record<string, unknown>): string {
  const queryAction = Array.isArray(req.query?.action)
    ? req.query?.action[0]
    : req.query?.action;
  const explicit = String(queryAction || body.action || '').trim().toLowerCase();
  if (explicit) return explicit;
  if ('code' in body || 'challengeToken' in body || 'otpId' in body) {
    return 'verify';
  }
  return 'send';
}

function escapeHtml(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidGeneralEmail(email: string): boolean {
  return (
    /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) &&
    !email.endsWith('@customers.glamourgalleria.top')
  );
}

function getSigningSecretForSend(): Buffer {
  const secretSource = process.env.OTP_SECRET || process.env.SMTP_PASS || '';
  if (secretSource) {
    return crypto.createHash('sha256').update(secretSource).digest();
  }
  return crypto.randomBytes(32);
}

function getSigningSecretForVerify(): Buffer | null {
  const secretSource = process.env.OTP_SECRET || process.env.SMTP_PASS || '';
  if (!secretSource) return null;
  return crypto.createHash('sha256').update(secretSource).digest();
}

function signOtpChallenge(payload: Record<string, unknown>, secret: Buffer): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

function verifyOtpChallenge(token: string): {
  otpId: string;
  email: string;
  purpose: string;
  salt: string;
  otpHash: string;
  expiresAtMs: number;
} | null {
  const secret = getSigningSecretForVerify();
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

async function handleSendOtp(
  body: Record<string, unknown>,
  res: VercelResponse
): Promise<void> {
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

  const expiryMs =
    purpose === 'customer_forgot_password'
      ? CUSTOMER_RECOVERY_OTP_EXPIRY_MS
      : OTP_EXPIRY_MS;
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
      hint: 'Verify SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (Gmail App Password), and OTP_FROM_EMAIL in Vercel Environment Variables.',
    });
    return;
  }

  otpCooldownMap.set(cooldownKey, resendAvailableAtMs);

  const challengeToken = signOtpChallenge(
    {
      otpId,
      email: targetEmail,
      purpose,
      salt,
      otpHash,
      expiresAtMs,
    },
    getSigningSecretForSend()
  );

  res.json({
    otpId,
    email: targetEmail,
    purpose,
    otpHash,
    expiresAt: new Date(expiresAtMs).toISOString(),
    resendAvailableAt: new Date(resendAvailableAtMs).toISOString(),
    challengeToken,
  });
}

function handleVerifyOtp(
  body: Record<string, unknown>,
  res: VercelResponse
): void {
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

  const currentAttempts = otpVerifyAttemptsMap.get(otpId) || 0;
  if (currentAttempts >= OTP_MAX_VERIFY_ATTEMPTS) {
    res.status(429).json({
      verified: false,
      error: 'Maximum verification attempts (5) exceeded. Please request a new OTP.',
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
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method === 'GET') {
    const smtpConfigured = Boolean(
      String(process.env.SMTP_HOST || '').trim() &&
        String(process.env.SMTP_USER || '').trim() &&
        String(process.env.SMTP_PASS || '').trim() &&
        String(process.env.OTP_FROM_EMAIL || process.env.SMTP_USER || '').trim()
    );
    res.status(200).json({
      ok: true,
      service: 'gg-otp',
      smtpConfigured,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = parseJsonBody(req.body);
    const action = resolveOtpAction(req, body);

    if (action === 'send') {
      await handleSendOtp(body, res);
      return;
    }
    if (action === 'verify') {
      handleVerifyOtp(body, res);
      return;
    }

    res.status(400).json({
      error: 'Unsupported OTP action. Use action=send or action=verify.',
    });
  } catch (err) {
    console.error('OTP handler error:', err);
    res.status(500).json({
      error: 'Could not send Email OTP. Please verify your SMTP configuration and try again.',
    });
  }
}
