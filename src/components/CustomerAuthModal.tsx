import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithGoogleWithFallback,
  updateProfile,
} from '../firebase';
import { Client } from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  ASIAN_COUNTRY_CODES,
  normalizeAsianPhone,
  parseAsianPhoneParts,
  validateEnglishName,
} from '../utils/calculations';
import { uploadMediaToCloudinary } from '../utils/cloudinary';
import {
  isInternalCustomerAuthEmail,
  isValidIndianPhone,
  mapCustomerAuthError,
  normalizeIndianPhone,
  phoneToInternalAuthEmail,
} from '../utils/customerPhoneAuth';
import {
  displayCustomerPhone,
  useBangladeshDetection,
} from '../utils/region';
import { CustomerAvatar } from './CustomerAvatar';

export interface GoogleOnboardingSeed {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  existingMobile?: string;
}

type AuthPanelView = 'login' | 'signup' | 'forgot';

interface CustomerAuthModalProps {
  open: boolean;
  bangladeshModeEnabled?: boolean;
  noticeBanner?: string;
  initialMode?: 'login' | 'signup';
  initialOnboardingUser?: GoogleOnboardingSeed | null;
  onClose: () => void;
  onSuccess: (client: Client) => void;
}

function extractFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: unknown }).code || '').trim();
  }
  return '';
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  open,
  bangladeshModeEnabled = true,
  noticeBanner = '',
  initialMode = 'login',
  initialOnboardingUser = null,
  onClose,
  onSuccess,
}) => {
  const { isBangladesh: geoIsBangladesh } = useBangladeshDetection();
  const isBangladesh = bangladeshModeEnabled && geoIsBangladesh;
  const [step, setStep] = useState<'signin' | 'onboarding'>('signin');
  const [authView, setAuthView] = useState<AuthPanelView>('login');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [recoveryInfoMessage, setRecoveryInfoMessage] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [submittingProfile, setSubmittingProfile] = useState(false);

  // Phone + Password Login state
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Phone + Password Sign Up state
  const [signupName, setSignupName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupRecoveryEmail, setSignupRecoveryEmail] = useState('');

  // Forgot Password state
  const [resetIdentifier, setResetIdentifier] = useState('');

  // Google user pending onboarding
  const [googleUid, setGoogleUid] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');
    if (initialOnboardingUser) {
      setGoogleUid(initialOnboardingUser.uid);
      setGoogleEmail(initialOnboardingUser.email);
      setFullName(
        initialOnboardingUser.displayName
          .replace(/[^A-Za-z .'-]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      );
      const cleanExistingPhone = displayCustomerPhone(
        initialOnboardingUser.existingMobile
      );
      if (cleanExistingPhone) {
        const parsedPhone = parseAsianPhoneParts(cleanExistingPhone);
        setCountryCode(parsedPhone.dialCode);
        setMobile(parsedPhone.nationalNumber);
      } else {
        setCountryCode(isBangladesh ? '+880' : '+91');
        setMobile('');
      }
      setProfilePhoto(initialOnboardingUser.photoURL || '');
      setStep('onboarding');
    } else {
      setCountryCode(isBangladesh ? '+880' : '+91');
      setAuthView(initialMode === 'signup' ? 'signup' : 'login');
      setStep('signin');
    }
  }, [open, initialOnboardingUser, initialMode, isBangladesh]);

  if (!open) return null;

  const switchAuthView = (nextView: AuthPanelView) => {
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');
    if (nextView === 'forgot' && !resetIdentifier.trim() && loginPhone.trim()) {
      setResetIdentifier(loginPhone.trim());
    }
    setAuthView(nextView);
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');
    setSigningIn(true);
    try {
      try {
        sessionStorage.setItem('gg_google_auth_intent', 'customer');
      } catch {
        // ignore storage errors
      }
      const result = await signInWithGoogleWithFallback();
      if (result.redirected || !result.user) {
        return;
      }
      try {
        sessionStorage.removeItem('gg_google_auth_intent');
      } catch {
        // ignore storage errors
      }
      const user = result.user;
      const resolved = await api.resolveGoogleCustomerAccount({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        detectedCountry: isBangladesh ? 'BD' : undefined,
        isBangladesh,
      });

      if (!resolved.needsOnboarding && resolved.client) {
        onSuccess(resolved.client);
        return;
      }

      const rawDisplayName = String(
        resolved.client?.name || user.displayName || ''
      )
        .replace(/[^A-Za-z .'-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      setGoogleUid(user.uid);
      setGoogleEmail(String(user.email || '').trim().toLowerCase());
      setFullName(rawDisplayName);
      const cleanExistingPhone = displayCustomerPhone(resolved.client?.mobile);
      if (cleanExistingPhone) {
        const parsedPhone = parseAsianPhoneParts(cleanExistingPhone);
        setCountryCode(parsedPhone.dialCode);
        setMobile(parsedPhone.nationalNumber);
      } else {
        setCountryCode(isBangladesh ? '+880' : '+91');
        setMobile('');
      }
      setProfilePhoto(
        resolved.client?.profilePhotoDataUrl || user.photoURL || ''
      );
      setStep('onboarding');
    } catch (err: unknown) {
      try {
        sessionStorage.removeItem('gg_google_auth_intent');
      } catch {
        // ignore storage errors
      }
      const code = extractFirebaseErrorCode(err);
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setError('Google sign-in was cancelled. Please try again.');
      } else {
        setError(
          formatApiError(err, 'Could not complete Google Sign-In. Please try again.')
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handlePhoneLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');

    const cleanPhone10 = normalizeIndianPhone(loginPhone);
    if (!isValidIndianPhone(cleanPhone10)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }

    setAuthBusy(true);
    try {
      const lookup = await api.lookupPhonePasswordAuthCandidates(cleanPhone10);
      const emailsToTry =
        lookup.candidateEmails.length > 0
          ? lookup.candidateEmails
          : [phoneToInternalAuthEmail(cleanPhone10)];

      let signedInUser = null as Awaited<
        ReturnType<typeof signInWithEmailAndPassword>
      >['user'] | null;
      let usedEmail = '';
      let lastErr: unknown = null;

      for (let idx = 0; idx < emailsToTry.length; idx += 1) {
        const candidateEmail = emailsToTry[idx];
        try {
          const cred = await signInWithEmailAndPassword(
            auth,
            candidateEmail,
            loginPassword
          );
          signedInUser = cred.user;
          usedEmail = candidateEmail;
          break;
        } catch (err: unknown) {
          lastErr = err;
          const code = extractFirebaseErrorCode(err);
          const hasMore = idx < emailsToTry.length - 1;
          if (
            hasMore &&
            (code === 'auth/user-not-found' || code === 'auth/invalid-credential')
          ) {
            continue;
          }
          break;
        }
      }

      if (!signedInUser) {
        const code = extractFirebaseErrorCode(lastErr);
        if (code) {
          setError(mapCustomerAuthError(code));
        } else {
          setError(
            formatApiError(lastErr, 'Incorrect mobile number or password.')
          );
        }
        return;
      }

      const resolvedEmail = String(signedInUser.email || usedEmail).trim().toLowerCase();
      const client = await api.syncPhonePasswordCustomerProfile({
        uid: signedInUser.uid,
        authEmail: resolvedEmail,
        phone: cleanPhone10,
        name: signedInUser.displayName || undefined,
        recoveryEmail: !isInternalCustomerAuthEmail(resolvedEmail)
          ? resolvedEmail
          : undefined,
        mode: 'login',
      });

      setLoginPassword('');
      onSuccess(client);
    } catch (err: unknown) {
      const code = extractFirebaseErrorCode(err);
      setError(
        code
          ? mapCustomerAuthError(code)
          : formatApiError(err, 'Incorrect mobile number or password.')
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePhoneSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');

    const nameCheck = validateEnglishName(signupName, 'Full Name');
    if (!nameCheck.valid) {
      setError(nameCheck.error || 'Please enter your full name in English.');
      return;
    }

    const cleanPhone10 = normalizeIndianPhone(signupPhone);
    if (!isValidIndianPhone(cleanPhone10)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    const cleanRecoveryEmail = signupRecoveryEmail.trim().toLowerCase();
    if (
      cleanRecoveryEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanRecoveryEmail)
    ) {
      setError('Please enter a valid recovery email address or leave it blank.');
      return;
    }

    setAuthBusy(true);
    try {
      const availability = await api.checkPhonePasswordSignupAvailability(
        cleanPhone10,
        cleanRecoveryEmail
      );
      const targetAuthEmail =
        cleanRecoveryEmail || availability.internalAliasEmail;

      let cred: Awaited<ReturnType<typeof createUserWithEmailAndPassword>>;
      try {
        cred = await createUserWithEmailAndPassword(
          auth,
          targetAuthEmail,
          signupPassword
        );
      } catch (authErr: unknown) {
        const code = extractFirebaseErrorCode(authErr);
        if (code === 'auth/email-already-in-use' && cleanRecoveryEmail) {
          setError(
            'This recovery email is already linked to another account. Please use a different email or leave Recovery Email blank.'
          );
          return;
        }
        setError(
          code
            ? mapCustomerAuthError(code)
            : formatApiError(authErr, 'Could not create your account. Please try again.')
        );
        return;
      }

      await updateProfile(cred.user, {
        displayName: nameCheck.cleaned,
      }).catch(() => undefined);

      let referredBy = '';
      try {
        const urlRef = new URLSearchParams(window.location.search).get('ref') || '';
        const storedRef = localStorage.getItem('gg_referred_by_v1') || '';
        referredBy = (urlRef || storedRef).trim();
      } catch {
        // ignore storage errors
      }

      const client = await api.syncPhonePasswordCustomerProfile({
        uid: cred.user.uid,
        authEmail: targetAuthEmail,
        phone: cleanPhone10,
        name: nameCheck.cleaned,
        recoveryEmail: cleanRecoveryEmail || undefined,
        referredBy,
        mode: 'signup',
      });

      setSignupPassword('');
      onSuccess(client);
    } catch (err: unknown) {
      const code = extractFirebaseErrorCode(err);
      setError(
        code
          ? mapCustomerAuthError(code)
          : formatApiError(err, 'Could not create your account. Please try again.')
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');

    const rawInput = resetIdentifier.trim();
    if (!rawInput) {
      setError('Please enter your 10-digit mobile number or recovery email.');
      return;
    }

    setAuthBusy(true);
    try {
      const target = await api.lookupCustomerPasswordRecoveryTarget(rawInput);

      if (!target.canSendReset) {
        if (target.reason === 'google_account') {
          setRecoveryInfoMessage(
            `This account${target.maskedEmail ? ` (${target.maskedEmail})` : ''} uses Google Sign-In and does not have a password. Please tap "Continue with Google" to log in.`
          );
          return;
        }
        if (target.reason === 'no_recovery_email') {
          setRecoveryInfoMessage(
            'No recovery email was linked to this mobile number during sign-up. To recover access, contact Glamour Galleria Support via Help Center or store WhatsApp with your registered 10-digit mobile number, or tap "Continue with Google" if you previously used Google Sign-In.'
          );
          return;
        }
        setRecoveryInfoMessage(
          'No password account was found for that mobile number. Double-check the number, create a new account, or use "Continue with Google".'
        );
        return;
      }

      await sendPasswordResetEmail(auth, target.resetEmail);
      setSuccessMessage(
        `Password reset email sent to ${target.maskedEmail}. Please check your inbox and spam folder, then log in with your new password.`
      );
    } catch (err: unknown) {
      const code = extractFirebaseErrorCode(err);
      if (code === 'auth/user-not-found') {
        setRecoveryInfoMessage(
          'No password-based login was found for that email address. If you signed up with Google, please use "Continue with Google".'
        );
      } else {
        setError(
          code
            ? mapCustomerAuthError(code)
            : formatApiError(err, 'Could not process password reset request.')
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    setUploadProgress(1);
    try {
      const record = await uploadMediaToCloudinary(file, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/customer/avatars',
        relatedEntityType: 'customer_avatar',
        allowedTypes: ['image'],
        onProgress: (pct) => setUploadProgress(pct),
      });
      setProfilePhoto(record.secureUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload profile photo. Please pick a valid JPG, PNG, or WEBP file.'
      );
    } finally {
      setUploadingPhoto(false);
      setUploadProgress(null);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isBangladesh && !profilePhoto.trim()) {
      setError('Please upload or keep your profile photo to complete setup.');
      return;
    }

    const nameCheck = validateEnglishName(fullName, 'Full Name');
    if (!nameCheck.valid) {
      setError(nameCheck.error || 'Please enter your full name in English.');
      return;
    }

    const trimmedMobile = mobile.trim();
    let formattedPhone = '';
    if (trimmedMobile) {
      const phoneCheck = normalizeAsianPhone(trimmedMobile, countryCode);
      if (!phoneCheck.valid) {
        setError(
          phoneCheck.error || 'Please enter a valid mobile number.'
        );
        return;
      }
      formattedPhone = phoneCheck.formatted;
    } else if (!isBangladesh) {
      setError('Please enter a valid mobile number.');
      return;
    }

    setSubmittingProfile(true);
    try {
      let referredBy = '';
      try {
        const urlRef = new URLSearchParams(window.location.search).get('ref') || '';
        const storedRef = localStorage.getItem('gg_referred_by_v1') || '';
        referredBy = (urlRef || storedRef).trim();
      } catch {
        // ignore storage errors
      }

      const client = await api.completeGoogleCustomerOnboarding({
        uid: googleUid,
        email: googleEmail,
        name: nameCheck.cleaned,
        mobile: formattedPhone,
        profilePhotoDataUrl: profilePhoto,
        referredBy,
        detectedCountry: isBangladesh ? 'BD' : undefined,
        isBangladesh,
      });
      onSuccess(client);
    } catch (err) {
      setError(formatApiError(err, 'Could not save your profile details.'));
    } finally {
      setSubmittingProfile(false);
    }
  };

  const headerTitle =
    step === 'onboarding'
      ? 'Complete Your Profile'
      : authView === 'signup'
        ? 'Create Your Account'
        : authView === 'forgot'
          ? 'Reset Your Password'
          : 'Sign In to Glamour Galleria';

  const headerSubtitle =
    step === 'onboarding'
      ? isBangladesh
        ? 'Quick Bangladesh setup — confirm your profile photo and name.'
        : 'Quick one-time setup — confirm your name, mobile number, and optional photo.'
      : authView === 'signup'
        ? 'Sign up in seconds with your mobile number or Google.'
        : authView === 'forgot'
          ? 'Recover access with your mobile number or recovery email.'
          : 'Log in with your mobile number & password or Google.';

  const googleButton = (
    <button
      type="button"
      disabled={signingIn || authBusy}
      onClick={handleGoogleSignIn}
      className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-[#E6D9EE] bg-white hover:bg-[#FDF9FC] hover:border-[#9333EA] py-2.5 px-5 text-sm font-bold text-[#1F122B] shadow-xs transition-all cursor-pointer disabled:opacity-60"
    >
      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
      </svg>
      <span>
        {signingIn ? 'Signing in with Google...' : 'Continue with Google'}
      </span>
    </button>
  );

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-auth-title"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl border border-[#EFE2F5] bg-white shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-[#F4ECF8] px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h2
              id="customer-auth-title"
              className="font-display-serif text-lg font-bold text-[#1F122B]"
            >
              {headerTitle}
            </h2>
            <p className="text-xs text-[#6B5B7B] mt-0.5">{headerSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#6B5B7B] hover:bg-[#FAF5FC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {noticeBanner && (
            <div className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] px-3.5 py-2.5 text-xs font-semibold text-[#6D28D9]">
              {noticeBanner}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs font-medium text-[#15803D]">
              {successMessage}
            </div>
          )}

          {recoveryInfoMessage && (
            <div className="rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3.5 py-3 text-xs leading-relaxed text-[#4A3B59] space-y-1">
              <div className="font-bold text-[#6D28D9]">Account Recovery Guidance</div>
              <p>{recoveryInfoMessage}</p>
            </div>
          )}

          {step === 'signin' ? (
            <div className="space-y-4">
              {authView !== 'forgot' && (
                <div className="grid grid-cols-2 rounded-2xl border border-[#EFE2F5] bg-[#FDF9FC] p-1 gap-1">
                  <button
                    type="button"
                    disabled={authBusy || signingIn}
                    onClick={() => switchAuthView('login')}
                    className={`rounded-xl py-2 text-xs font-bold transition-all cursor-pointer ${
                      authView === 'login'
                        ? 'bg-gradient-to-r from-[#DB2777] to-[#7E22CE] text-white shadow-xs'
                        : 'text-[#5B4B6B] hover:text-[#1F122B]'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    disabled={authBusy || signingIn}
                    onClick={() => switchAuthView('signup')}
                    className={`rounded-xl py-2 text-xs font-bold transition-all cursor-pointer ${
                      authView === 'signup'
                        ? 'bg-gradient-to-r from-[#DB2777] to-[#7E22CE] text-white shadow-xs'
                        : 'text-[#5B4B6B] hover:text-[#1F122B]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {authView === 'login' && (
                <form onSubmit={handlePhoneLoginSubmit} noValidate className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="customer-login-phone"
                      className="block text-xs font-semibold text-[#4A3B59] mb-1"
                    >
                      Mobile Number <span className="text-[#DB2777]">*</span>
                    </label>
                    <div className="flex items-stretch rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                      <span className="inline-flex items-center gap-1.5 px-3 bg-[#F6EFFA] border-r border-[#E6D9EE] text-xs font-mono-num font-bold text-[#6D28D9] select-none shrink-0">
                        <Phone className="w-3.5 h-3.5 text-[#9333EA]" />
                        <span>+91</span>
                      </span>
                      <input
                        id="customer-login-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={14}
                        autoComplete="tel-national"
                        value={loginPhone}
                        onChange={(e) => setLoginPhone(e.target.value)}
                        placeholder="9876543210"
                        className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-mono-num text-[#1F122B] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="customer-login-password"
                        className="block text-xs font-semibold text-[#4A3B59]"
                      >
                        Password <span className="text-[#DB2777]">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => switchAuthView('forgot')}
                        className="text-[11px] font-bold text-[#7E22CE] hover:text-[#DB2777] hover:underline cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                      <span className="pl-3 text-[#9333EA] shrink-0">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        id="customer-login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="px-3 py-2.5 text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer shrink-0"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy || signingIn}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 px-4 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>{authBusy ? 'Logging in...' : 'Log In'}</span>
                  </button>
                </form>
              )}

              {authView === 'signup' && (
                <form onSubmit={handlePhoneSignupSubmit} noValidate className="space-y-3">
                  <div>
                    <label
                      htmlFor="customer-signup-name"
                      className="block text-xs font-semibold text-[#4A3B59] mb-1"
                    >
                      Full Name <span className="text-[#DB2777]">*</span>
                    </label>
                    <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                      <span className="pl-3 text-[#9333EA] shrink-0">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        id="customer-signup-name"
                        type="text"
                        autoComplete="name"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        placeholder="Your full name in English"
                        className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="customer-signup-phone"
                      className="block text-xs font-semibold text-[#4A3B59] mb-1"
                    >
                      10-Digit Mobile Number <span className="text-[#DB2777]">*</span>
                    </label>
                    <div className="flex items-stretch rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                      <span className="inline-flex items-center gap-1.5 px-3 bg-[#F6EFFA] border-r border-[#E6D9EE] text-xs font-mono-num font-bold text-[#6D28D9] select-none shrink-0">
                        <Phone className="w-3.5 h-3.5 text-[#9333EA]" />
                        <span>+91</span>
                      </span>
                      <input
                        id="customer-signup-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={14}
                        autoComplete="tel-national"
                        value={signupPhone}
                        onChange={(e) => setSignupPhone(e.target.value)}
                        placeholder="9876543210"
                        className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-mono-num text-[#1F122B] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="customer-signup-password"
                      className="block text-xs font-semibold text-[#4A3B59] mb-1"
                    >
                      Password <span className="text-[#DB2777]">*</span>{' '}
                      <span className="text-[11px] font-normal text-[#6B5B7B]">
                        (min 6 characters)
                      </span>
                    </label>
                    <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                      <span className="pl-3 text-[#9333EA] shrink-0">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        id="customer-signup-password"
                        type={showSignupPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword((prev) => !prev)}
                        aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                        className="px-3 py-2.5 text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer shrink-0"
                      >
                        {showSignupPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="customer-signup-recovery-email"
                      className="block text-xs font-semibold text-[#4A3B59] mb-1"
                    >
                      Recovery Email{' '}
                      <span className="text-[11px] font-normal text-[#6B5B7B]">
                        (Optional — for password reset)
                      </span>
                    </label>
                    <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                      <span className="pl-3 text-[#9333EA] shrink-0">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        id="customer-signup-recovery-email"
                        type="email"
                        autoComplete="email"
                        value={signupRecoveryEmail}
                        onChange={(e) => setSignupRecoveryEmail(e.target.value)}
                        placeholder="you@gmail.com (optional)"
                        className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy || signingIn}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 px-4 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>{authBusy ? 'Creating Account...' : 'Create Account'}</span>
                  </button>
                </form>
              )}

              {authView === 'forgot' && (
                <form onSubmit={handleForgotPasswordSubmit} noValidate className="space-y-3.5">
                  <button
                    type="button"
                    onClick={() => switchAuthView('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6D28D9] hover:text-[#DB2777] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Log In</span>
                  </button>

                  <div>
                    <label
                      htmlFor="customer-reset-identifier"
                      className="block text-xs font-semibold text-[#4A3B59] mb-1"
                    >
                      Registered Mobile Number or Recovery Email{' '}
                      <span className="text-[#DB2777]">*</span>
                    </label>
                    <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                      <span className="pl-3 text-[#9333EA] shrink-0">
                        <KeyRound className="w-4 h-4" />
                      </span>
                      <input
                        id="customer-reset-identifier"
                        type="text"
                        value={resetIdentifier}
                        onChange={(e) => setResetIdentifier(e.target.value)}
                        placeholder="10-digit phone or recovery email"
                        className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                      />
                    </div>
                    <p className="text-[11px] text-[#6B5B7B] mt-1.5 leading-relaxed">
                      If a recovery email is linked to your account, we will send a secure password reset link directly to your inbox.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy || signingIn}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 px-4 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {authBusy ? 'Sending Reset Link...' : 'Send Reset Email'}
                    </span>
                  </button>
                </form>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[#EFE2F5]" />
                <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#8E7C9E]">
                  or
                </span>
                <div className="flex-1 border-t border-[#EFE2F5]" />
              </div>

              {googleButton}

              <p className="text-[11px] text-center text-[#6B5B7B] leading-relaxed">
                {isBangladesh
                  ? 'Google Sign-In works seamlessly too — returning customers go straight into their account.'
                  : 'Use your +91 mobile number & password or Continue with Google for instant checkout & order tracking.'}
              </p>
            </div>
          ) : (
            <form onSubmit={handleCompleteOnboarding} noValidate className="space-y-4">
              {googleEmail && (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2 text-xs font-semibold text-[#15803D] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">Google verified: {googleEmail}</span>
                </div>
              )}

              {/* 1. Profile Photo Upload (pre-filled with Google photo; required for BD) */}
              <div className="flex items-center gap-3.5 rounded-2xl border border-[#F4ECF8] bg-[#FDF9FC] p-3">
                <CustomerAvatar
                  photoDataUrl={profilePhoto}
                  name={fullName}
                  size={56}
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-[#1F122B]">
                    Profile Photo{' '}
                    {isBangladesh ? (
                      <span className="text-[#DB2777]">*</span>
                    ) : (
                      <span className="text-[11px] font-normal text-[#6B5B7B]">
                        (Optional)
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8B4FE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer">
                      <Camera className="w-3 h-3" />
                      <span>
                        {uploadingPhoto
                          ? `Uploading${uploadProgress !== null ? ` ${uploadProgress}%` : ''}...`
                          : profilePhoto
                            ? 'Change Photo'
                            : 'Upload Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingPhoto}
                        onChange={handlePhotoUpload}
                        className="sr-only"
                      />
                    </label>
                    {profilePhoto && !isBangladesh && (
                      <button
                        type="button"
                        onClick={() => setProfilePhoto('')}
                        className="text-[11px] font-semibold text-[#BE123C] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Full Name */}
              <div>
                <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                  Full Name (in English) <span className="text-[#DB2777]">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name in English"
                  className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3.5 py-2.5 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                />
              </div>

              {/* 3. Mobile Number (Optional for Bangladesh visitors) */}
              <div>
                <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                  Mobile Number{' '}
                  {isBangladesh ? (
                    <span className="text-[11px] font-normal text-[#6B5B7B]">
                      (Optional)
                    </span>
                  ) : (
                    <span className="text-[#DB2777]">*</span>
                  )}
                </label>
                <div className="flex items-stretch rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                  <div className="relative inline-flex items-center bg-[#F6EFFA] border-r border-[#E6D9EE] shrink-0 max-w-[148px]">
                    <Phone className="w-3.5 h-3.5 text-[#9333EA] ml-2.5 shrink-0 pointer-events-none" />
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="appearance-none bg-transparent pl-1.5 pr-6 py-2.5 text-xs font-mono-num font-bold text-[#6D28D9] focus:outline-none cursor-pointer truncate max-w-[126px]"
                    >
                      {ASIAN_COUNTRY_CODES.map((country) => (
                        <option key={`${country.iso}-${country.dialCode}`} value={country.dialCode}>
                          {country.name} ({country.dialCode})
                        </option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-2 text-[10px] text-[#7E22CE]">
                      ▾
                    </span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    required={!isBangladesh}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={
                      countryCode === '+880'
                        ? '01712345678 (optional)'
                        : countryCode === '+91'
                          ? '9876543210'
                          : 'Enter mobile number'
                    }
                    className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-mono-num text-[#1F122B] focus:outline-none"
                  />
                </div>
              </div>

              <p className="text-[11px] text-[#6B5B7B]">
                No address needed right now — you can save your details later in your Account.
              </p>

              <button
                type="submit"
                disabled={submittingProfile || uploadingPhoto}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 px-4 text-xs sm:text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {submittingProfile
                    ? 'Saving Account...'
                    : 'Save & Continue'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
