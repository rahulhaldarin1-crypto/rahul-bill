import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import nodemailer from 'nodemailer';

const ADMIN_OTP_EMAIL = 'rahulhaldar.in@gmail.com';
const OTP_EXPIRY_MS = 5 * 60 * 1000;
const CUSTOMER_RECOVERY_OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;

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

function getSigningSecret(): Buffer {
  const secretSource = process.env.OTP_SECRET || process.env.SMTP_PASS || '';
  if (secretSource) {
    return crypto.createHash('sha256').update(secretSource).digest();
  }
  return crypto.randomBytes(32);
}

function signOtpChallenge(payload: Record<string, unknown>, secret: Buffer): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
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

    if (purpose === 'customer_forgot_password') {
      if (!isValidGeneralEmail(targetEmail)) {
        res.status(400).json({
          error: 'Please provide a valid recovery email address for OTP verification.',
        });
        return;
      }
    } else if (!/^[a-z0-9._%+-]+@gmail\.com$/i.test(targetEmail)) {
      res.status(400).json({
        error: 'Please enter a valid @gmail.com email address for OTP verification.',
      });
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
          'Email OTP service is not configured yet. Please configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and OTP_FROM_EMAIL environment variables.',
      });
      return;
    }

    const nowMs = Date.now();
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
    };
    const purposeLabel = purposeLabelMap[purpose] || 'Verification';

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: `"Glamour Galleria" <${fromEmail}>`,
      to: targetEmail,
      subject: `Glamour Galleria - Your 6-Digit OTP (${purposeLabel})`,
      text: `Your Glamour Galleria 6-digit verification code for ${purposeLabel} is: ${code}\n\nThis code is valid for ${expiryMinutes} minutes. Do not share this code with anyone.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #EFE2F5; border-radius: 16px; background: #FDF9FC; color: #1F122B;">
          <h2 style="margin: 0 0 8px; color: #6D28D9; font-size: 20px;">Glamour Galleria</h2>
          <p style="margin: 0 0 16px; font-size: 13px; color: #5B4B6B;">${escapeHtml(purposeLabel)}</p>
          <p style="margin: 0 0 12px; font-size: 14px;">Use the 6-digit OTP below to complete your verification:</p>
          <div style="margin: 16px 0; padding: 14px 20px; background: #FFFFFF; border: 1px solid #D8B4FE; border-radius: 12px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #7E22CE; font-family: monospace;">
            ${escapeHtml(code)}
          </div>
          <p style="margin: 0; font-size: 12px; color: #6B5B7B;">This code expires in <strong>${expiryMinutes} minutes</strong>. If you did not request this code, you can safely ignore this email.</p>
        </div>
      `,
    });

    const challengeToken = signOtpChallenge(
      {
        otpId,
        email: targetEmail,
        purpose,
        salt,
        otpHash,
        expiresAtMs,
      },
      getSigningSecret()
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
  } catch (err) {
    console.error('OTP send error:', err);
    res.status(500).json({
      error: 'Could not send Email OTP. Please verify your SMTP configuration and try again.',
    });
  }
}
