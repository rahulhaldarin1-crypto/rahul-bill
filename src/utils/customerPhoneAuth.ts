// Customer Phone + Password Auth & Recovery Helper for Glamour Galleria

export const CUSTOMER_SECURITY_QUESTIONS: string[] = [
  'What is your birth city or hometown?',
  'What is your favorite color?',
  'What is your childhood nickname?',
  "What is your mother's first name?",
];

export function normalizeIndianPhone(rawPhone = ''): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 14 && digits.startsWith('0091')) {
    return digits.slice(4);
  }
  if (digits.length === 13 && digits.startsWith('091')) {
    return digits.slice(3);
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianPhone(rawPhone = ''): boolean {
  const clean = normalizeIndianPhone(rawPhone);
  return /^[6-9]\d{9}$/.test(clean);
}

export function normalizeSecurityAnswer(answer = ''): string {
  return String(answer || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeRecoveryEmail(email = ''): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidRecoveryEmail(email = ''): boolean {
  const clean = normalizeRecoveryEmail(email);
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(clean);
}

export function phoneToInternalAuthEmail(rawPhone = ''): string {
  const clean = normalizeIndianPhone(rawPhone);
  if (!isValidIndianPhone(clean)) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }
  return `91${clean}@customers.glamourgalleria.top`;
}

export function isInternalCustomerAuthEmail(email = ''): boolean {
  return String(email || '')
    .trim()
    .toLowerCase()
    .endsWith('@customers.glamourgalleria.top');
}

export function maskEmailForDisplay(email = ''): string {
  const clean = String(email || '').trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 1) return clean;
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}${domain}`;
}

export function maskPhoneForDisplay(rawPhone = ''): string {
  const digits = normalizeIndianPhone(rawPhone);
  if (digits.length >= 10) {
    return `+91 ••••••${digits.slice(-4)}`;
  }
  if (digits.length >= 4) {
    return `••••${digits.slice(-4)}`;
  }
  return 'Registered mobile number';
}

export function mapCustomerAuthError(errorCode = ''): string {
  switch (errorCode) {
    case 'auth/email-already-in-use':
      return 'This mobile number is already registered. Please log in or tap Forgot Password.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect mobile number or password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please try again after a few minutes.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address or 10-digit mobile number.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Could not sign in with Firebase Email/Password directly. Please try again or Continue with Google.';
    default:
      return 'Unable to complete request. Please check your details and try again.';
  }
}
