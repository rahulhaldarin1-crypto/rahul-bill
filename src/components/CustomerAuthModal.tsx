import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithGoogleWithFallback,
  updateProfile,
} from '../firebase';
import { Client } from '../types/business';
import {
  getStoredDeviceGuestProfile,
  hydrateDeviceGuestStorage,
  StoredDeviceGuestProfile,
} from '../utils/adminAuth';
import { api, formatApiError } from '../utils/api';
import {
  ASIAN_COUNTRY_CODES,
  buildForgotPasswordWhatsAppUrl,
  normalizeAsianPhone,
  OTP_RESEND_COOLDOWN_SEC,
  parseAsianPhoneParts,
  validateEnglishName,
} from '../utils/calculations';
import { uploadMediaToCloudinary } from '../utils/cloudinary';
import {
  CUSTOMER_SECURITY_QUESTIONS,
  isInternalCustomerAuthEmail,
  isValidIndianPhone,
  isValidRecoveryEmail,
  mapCustomerAuthError,
  normalizeIndianPhone,
  normalizeRecoveryEmail,
  normalizeSecurityAnswer,
  phoneToInternalAuthEmail,
} from '../utils/customerPhoneAuth';
import { sanitizeNumericInput } from '../utils/numberInput';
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
  allowGuestMode?: boolean;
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
  allowGuestMode = false,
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
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestNameStepOpen, setGuestNameStepOpen] = useState(false);
  const [guestNameInput, setGuestNameInput] = useState('');
  const [savedDeviceGuest, setSavedDeviceGuest] =
    useState<StoredDeviceGuestProfile | null>(() => getStoredDeviceGuestProfile());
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
  const [signupSecurityQuestion, setSignupSecurityQuestion] = useState(
    CUSTOMER_SECURITY_QUESTIONS[0]
  );
  const [signupSecurityAnswer, setSignupSecurityAnswer] = useState('');

  // Conditional Forgot Password state (Email OTP OR Non-Email Verification)
  const [forgotStage, setForgotStage] = useState<
    'lookup' | 'verify_reset' | 'non_email_verify'
  >('lookup');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [forgotClientId, setForgotClientId] = useState('');
  const [forgotPhone10, setForgotPhone10] = useState('');
  const [forgotMaskedPhone, setForgotMaskedPhone] = useState('');
  const [forgotRecoveryEmail, setForgotRecoveryEmail] = useState('');
  const [forgotMaskedEmail, setForgotMaskedEmail] = useState('');
  const [forgotOtpId, setForgotOtpId] = useState('');
  const [forgotChallengeToken, setForgotChallengeToken] = useState('');
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotCooldownSec, setForgotCooldownSec] = useState(0);

  // Non-Email Alternative Recovery state
  const [forgotHasSecurityQuestion, setForgotHasSecurityQuestion] = useState(false);
  const [forgotSecurityQuestionLabel, setForgotSecurityQuestionLabel] = useState('');
  const [forgotHasPinCode, setForgotHasPinCode] = useState(false);
  const [forgotHasCity, setForgotHasCity] = useState(false);
  const [forgotHasRecentOrder, setForgotHasRecentOrder] = useState(false);
  const [forgotIsLocked, setForgotIsLocked] = useState(false);
  const [forgotLockMinutes, setForgotLockMinutes] = useState(0);
  const [forgotVerifyPhone, setForgotVerifyPhone] = useState('');
  const [forgotVerifyFullName, setForgotVerifyFullName] = useState('');
  const [forgotVerifySecurityAnswer, setForgotVerifySecurityAnswer] = useState('');
  const [forgotVerifyAccountDetail, setForgotVerifyAccountDetail] = useState('');
  const [forgotSupportSubmitted, setForgotSupportSubmitted] = useState(false);
  const [forgotSupportWhatsappUrl, setForgotSupportWhatsappUrl] = useState('');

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
    if (forgotCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setForgotCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [forgotCooldownSec]);

  const resetForgotPasswordFlow = () => {
    setForgotStage('lookup');
    setForgotClientId('');
    setForgotPhone10('');
    setForgotMaskedPhone('');
    setForgotRecoveryEmail('');
    setForgotMaskedEmail('');
    setForgotOtpId('');
    setForgotChallengeToken('');
    setForgotOtpCode('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotPassword(false);
    setForgotCooldownSec(0);
    setForgotHasSecurityQuestion(false);
    setForgotSecurityQuestionLabel('');
    setForgotHasPinCode(false);
    setForgotHasCity(false);
    setForgotHasRecentOrder(false);
    setForgotIsLocked(false);
    setForgotLockMinutes(0);
    setForgotVerifyPhone('');
    setForgotVerifyFullName('');
    setForgotVerifySecurityAnswer('');
    setForgotVerifyAccountDetail('');
    setForgotSupportSubmitted(false);
    setForgotSupportWhatsappUrl('');
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');
    setGuestNameStepOpen(false);
    setGuestNameInput('');
    setSavedDeviceGuest(getStoredDeviceGuestProfile());
    void hydrateDeviceGuestStorage().then((hydrated) => {
      if (hydrated) setSavedDeviceGuest(hydrated);
    });
    resetForgotPasswordFlow();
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
    if (nextView === 'forgot') {
      resetForgotPasswordFlow();
      if (!resetIdentifier.trim() && loginPhone.trim()) {
        setResetIdentifier(loginPhone.trim());
      }
    }
    setAuthView(nextView);
  };

  const handleGuestContinue = async (preferredName?: string) => {
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');

    const cleanPreferred = String(preferredName || '').trim();
    const existingSaved =
      (await hydrateDeviceGuestStorage()) || getStoredDeviceGuestProfile();
    if (!existingSaved && !cleanPreferred) {
      setSavedDeviceGuest(null);
      setGuestNameStepOpen(true);
      return;
    }

    setGuestBusy(true);
    try {
      const guestClient = await api.createGuestGgCustomer(
        cleanPreferred || undefined
      );
      setSavedDeviceGuest(getStoredDeviceGuestProfile());
      onSuccess(guestClient);
    } catch (err: unknown) {
      setError(
        formatApiError(
          err,
          'Could not start Guest session right now. Please try again.'
        )
      );
    } finally {
      setGuestBusy(false);
    }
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
      setError('Please enter a valid 10-digit Indian mobile number (+91).');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }

    setAuthBusy(true);
    try {
      const lookup = await api.lookupPhonePasswordAuthCandidates(cleanPhone10);
      const internalAliasEmail = phoneToInternalAuthEmail(cleanPhone10);
      const emailsToTry = Array.from(
        new Set([internalAliasEmail, ...lookup.candidateEmails])
      );

      // If this customer reset their password via Email OTP, validate the updated hashed password first
      // so the previous pre-reset Firebase Auth password cannot be used to bypass the reset.
      if (lookup.client?.passwordResetAuthPending) {
        const verifiedClient = await api.verifyPhonePasswordFallbackLogin(
          cleanPhone10,
          loginPassword
        );
        // Best-effort Firebase Auth session refresh if matching (non-blocking)
        await signInWithEmailAndPassword(
          auth,
          emailsToTry[0] || internalAliasEmail,
          loginPassword
        ).catch(() => undefined);
        setLoginPassword('');
        onSuccess(verifiedClient);
        return;
      }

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
        // Fallback check for accounts with hashed password stored in Firestore (e.g. legacy or Email-OTP reset)
        if (
          lookup.client?.passwordHash &&
          (code === 'auth/wrong-password' ||
            code === 'auth/invalid-credential' ||
            code === 'auth/user-not-found' ||
            code === 'auth/operation-not-allowed')
        ) {
          try {
            const fallbackClient = await api.verifyPhonePasswordFallbackLogin(
              cleanPhone10,
              loginPassword
            );
            setLoginPassword('');
            onSuccess(fallbackClient);
            return;
          } catch {
            // Fall through to standard error below
          }
        }
        if (code) {
          setError(mapCustomerAuthError(code));
        } else {
          setError(
            formatApiError(lastErr, 'Incorrect mobile number or password.')
          );
        }
        return;
      }

      const resolvedEmail = String(signedInUser.email || usedEmail)
        .trim()
        .toLowerCase();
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
      setError('Please enter a valid 10-digit Indian mobile number (+91).');
      return;
    }

    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    const cleanRecoveryEmail = normalizeRecoveryEmail(signupRecoveryEmail);
    if (
      cleanRecoveryEmail &&
      (!isValidRecoveryEmail(cleanRecoveryEmail) ||
        isInternalCustomerAuthEmail(cleanRecoveryEmail))
    ) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }

    const cleanSecAnswerRaw = signupSecurityAnswer.trim();
    if (cleanSecAnswerRaw && normalizeSecurityAnswer(cleanSecAnswerRaw).length < 2) {
      setError('Security answer must be at least 2 characters long, or leave it blank.');
      return;
    }

    setAuthBusy(true);
    try {
      const availability = await api.checkPhonePasswordSignupAvailability(
        cleanPhone10,
        cleanRecoveryEmail
      );
      const internalAuthEmail = availability.internalAliasEmail;

      let firebaseUid = '';
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          internalAuthEmail,
          signupPassword
        );
        firebaseUid = cred.user.uid;
        await updateProfile(cred.user, {
          displayName: nameCheck.cleaned,
        }).catch(() => undefined);
      } catch (authErr: unknown) {
        const code = extractFirebaseErrorCode(authErr);
        // Allow Firestore-backed phone+password registration cleanly if Email/Password provider is unavailable
        if (code !== 'auth/operation-not-allowed') {
          setError(
            code
              ? mapCustomerAuthError(code)
              : formatApiError(authErr, 'Could not create your account. Please try again.')
          );
          return;
        }
      }

      let referredBy = '';
      try {
        const urlRef = new URLSearchParams(window.location.search).get('ref') || '';
        const storedRef = localStorage.getItem('gg_referred_by_v1') || '';
        referredBy = (urlRef || storedRef).trim();
      } catch {
        // ignore storage errors
      }

      const client = await api.syncPhonePasswordCustomerProfile({
        uid: firebaseUid || undefined,
        authEmail: internalAuthEmail,
        phone: cleanPhone10,
        name: nameCheck.cleaned,
        recoveryEmail: cleanRecoveryEmail || undefined,
        password: signupPassword,
        securityQuestion: cleanSecAnswerRaw ? signupSecurityQuestion : undefined,
        securityAnswer: cleanSecAnswerRaw || undefined,
        referredBy,
        mode: 'signup',
      });

      setSignupPassword('');
      setSignupSecurityAnswer('');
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

  const handleForgotLookupAndSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');

    const rawInput = resetIdentifier.trim();
    if (!rawInput) {
      setError('Please enter your registered 10-digit phone number or linked email.');
      return;
    }

    setAuthBusy(true);
    try {
      const target = await api.lookupCustomerPasswordRecoveryTarget(rawInput);

      if ('reason' in target) {
        if (target.reason === 'google_account') {
          setRecoveryInfoMessage(
            `This account${target.maskedEmail ? ` (${target.maskedEmail})` : ''} uses Google Sign-In and does not have a password. Please tap "Continue with Google" to log in.`
          );
          return;
        }
        setRecoveryInfoMessage(
          'No customer account was found for that mobile number or email. Please double-check your details, create a new account, or contact store support.'
        );
        return;
      }

      if (target.mode === 'email_otp') {
        const otpRes = await api.sendEmailOtp(
          target.resetEmail,
          'customer_forgot_password'
        );

        setForgotClientId(target.clientId);
        setForgotPhone10(target.phone10);
        setForgotRecoveryEmail(otpRes.email);
        setForgotMaskedEmail(target.maskedEmail);
        setForgotOtpId(otpRes.otpId);
        setForgotChallengeToken(otpRes.challengeToken);
        setForgotOtpCode('');
        setForgotNewPassword('');
        setForgotConfirmPassword('');
        setForgotCooldownSec(OTP_RESEND_COOLDOWN_SEC);
        setForgotStage('verify_reset');
        setSuccessMessage(
          `6-digit OTP sent to ${target.maskedEmail}. Valid for 10 minutes (up to 5 attempts).`
        );
        return;
      }

      // Non-email alternative recovery path (no email linked to this account)
      setForgotClientId(target.clientId);
      setForgotPhone10(target.phone10);
      setForgotMaskedPhone(target.maskedPhone);
      setForgotHasSecurityQuestion(target.hasSecurityQuestion);
      setForgotSecurityQuestionLabel(target.securityQuestionLabel);
      setForgotHasPinCode(target.hasPinCode);
      setForgotHasCity(target.hasCity);
      setForgotHasRecentOrder(target.hasRecentOrder);
      setForgotIsLocked(target.isLocked);
      setForgotLockMinutes(target.lockMinutesRemaining);
      setForgotVerifyPhone(
        !rawInput.includes('@') && isValidIndianPhone(rawInput)
          ? normalizeIndianPhone(rawInput)
          : ''
      );
      setForgotVerifyFullName('');
      setForgotVerifySecurityAnswer('');
      setForgotVerifyAccountDetail('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setForgotSupportSubmitted(false);
      setForgotSupportWhatsappUrl('');
      setForgotStage('non_email_verify');
    } catch (err: unknown) {
      const msg = formatApiError(
        err,
        'Could not check your account for password recovery. Please try again.'
      );
      const waitMatch = msg.match(/Please wait (\d+)s/i);
      if (waitMatch) {
        const waitNum = parseInt(waitMatch[1], 10);
        if (Number.isFinite(waitNum) && waitNum > 0) {
          setForgotCooldownSec(waitNum);
        }
      }
      setError(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendForgotOtp = async () => {
    if (!forgotRecoveryEmail || forgotCooldownSec > 0 || authBusy) return;
    setError('');
    setSuccessMessage('');
    setAuthBusy(true);
    try {
      const otpRes = await api.sendEmailOtp(
        forgotRecoveryEmail,
        'customer_forgot_password'
      );
      setForgotOtpId(otpRes.otpId);
      setForgotChallengeToken(otpRes.challengeToken);
      setForgotOtpCode('');
      setForgotCooldownSec(OTP_RESEND_COOLDOWN_SEC);
      setSuccessMessage(
        `New 6-digit OTP sent to ${forgotMaskedEmail || forgotRecoveryEmail}. Valid for 10 minutes.`
      );
    } catch (err: unknown) {
      const msg = formatApiError(err, 'Could not resend OTP. Please try again.');
      const waitMatch = msg.match(/Please wait (\d+)s/i);
      if (waitMatch) {
        const waitNum = parseInt(waitMatch[1], 10);
        if (Number.isFinite(waitNum) && waitNum > 0) {
          setForgotCooldownSec(waitNum);
        }
      }
      setError(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotVerifyAndResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');

    const cleanOtp = forgotOtpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Please enter the exact 6-digit Email OTP sent to your recovery email.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('New password and Confirm Password do not match.');
      return;
    }

    setAuthBusy(true);
    try {
      await api.verifyEmailOtp({
        otpId: forgotOtpId,
        email: forgotRecoveryEmail,
        purpose: 'customer_forgot_password',
        code: cleanOtp,
        challengeToken: forgotChallengeToken,
      });

      const resetRes = await api.resetCustomerPasswordWithOtp({
        clientId: forgotClientId || undefined,
        email: forgotRecoveryEmail,
        otpId: forgotOtpId,
        newPassword: forgotNewPassword,
      });

      const restoredPhone = resetRes.phone10 || forgotPhone10;
      resetForgotPasswordFlow();
      if (restoredPhone) {
        setLoginPhone(restoredPhone);
      }
      setLoginPassword('');
      setAuthView('login');
      setSuccessMessage(
        'Password updated successfully! You can now log in immediately with your new password.'
      );
    } catch (err: unknown) {
      setError(
        formatApiError(
          err,
          'Could not verify OTP or update your password. Please try again.'
        )
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleNonEmailVerifyAndResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setRecoveryInfoMessage('');

    const cleanPhone = normalizeIndianPhone(forgotVerifyPhone || forgotPhone10);
    if (!isValidIndianPhone(cleanPhone)) {
      setError('Please enter your valid 10-digit registered mobile number.');
      return;
    }
    if (forgotVerifyFullName.trim().length < 2) {
      setError('Please enter the registered full name on your account.');
      return;
    }

    const canSelfVerify =
      forgotHasSecurityQuestion ||
      forgotHasPinCode ||
      forgotHasCity ||
      forgotHasRecentOrder;

    if (!canSelfVerify) {
      setAuthBusy(true);
      try {
        const res = await api.submitNonEmailPasswordRecoveryRequest({
          clientId: forgotClientId || undefined,
          phone: cleanPhone,
          fullName: forgotVerifyFullName.trim(),
        });
        setForgotSupportWhatsappUrl(res.whatsappUrl);
        setForgotSupportSubmitted(true);
        setSuccessMessage(
          'Verification request submitted to Glamour Galleria support! You can also message store WhatsApp directly for instant assistance.'
        );
      } catch (err: unknown) {
        setError(
          formatApiError(
            err,
            'Could not verify your details. Please check your mobile number and full name.'
          )
        );
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (forgotHasSecurityQuestion && !forgotVerifySecurityAnswer.trim()) {
      setError('Please enter the answer to your security question.');
      return;
    }
    if (!forgotHasSecurityQuestion && !forgotVerifyAccountDetail.trim()) {
      setError(
        'Please enter your saved delivery PIN code, delivery city, or a recent order number.'
      );
      return;
    }
    if (forgotNewPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('New password and Confirm Password do not match.');
      return;
    }

    setAuthBusy(true);
    try {
      const resetRes = await api.verifyAndResetCustomerPasswordWithoutEmail({
        clientId: forgotClientId || undefined,
        phone: cleanPhone,
        fullName: forgotVerifyFullName.trim(),
        securityAnswer: forgotHasSecurityQuestion
          ? forgotVerifySecurityAnswer.trim()
          : undefined,
        accountDetail: !forgotHasSecurityQuestion
          ? forgotVerifyAccountDetail.trim()
          : undefined,
        newPassword: forgotNewPassword,
      });

      const restoredPhone = resetRes.phone10 || cleanPhone;
      resetForgotPasswordFlow();
      if (restoredPhone) {
        setLoginPhone(restoredPhone);
      }
      setLoginPassword('');
      setAuthView('login');
      setSuccessMessage(
        'Identity verified and password updated! You can now log in immediately with your new password.'
      );
    } catch (err: unknown) {
      setError(
        formatApiError(
          err,
          'Could not verify your account details. Please check your inputs and try again.'
        )
      );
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
        ? 'Create an account with your mobile number (no OTP needed) or Google.'
        : authView === 'forgot'
          ? forgotStage === 'verify_reset'
            ? 'Enter the 6-digit Email OTP and choose a new password.'
            : forgotStage === 'non_email_verify'
              ? 'Verify your registered mobile number & account details to reset.'
              : 'Reset via Email OTP or mobile + account verification.'
          : 'Log in with your mobile number & password or Google.';

  const googleButton = (
    <button
      type="button"
      disabled={signingIn || authBusy || guestBusy}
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
                      Email / Gmail Address{' '}
                      <span className="text-[11px] font-medium text-[#6B5B7B]">
                        (Optional — no OTP needed on sign-up)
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
                    <p className="text-[11px] text-[#6B5B7B] mt-1">
                      Optional — used only to send a 6-digit OTP if you ever forget your password.
                    </p>
                  </div>

                  {!signupRecoveryEmail.trim() && (
                    <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FC] p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6D28D9]">
                        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Recovery Security Question{' '}
                          <span className="font-normal text-[#6B5B7B]">
                            (Optional — instant password reset without email)
                          </span>
                        </span>
                      </div>
                      <select
                        aria-label="Recovery security question"
                        value={signupSecurityQuestion}
                        onChange={(e) => setSignupSecurityQuestion(e.target.value)}
                        className="w-full rounded-xl border border-[#E6D9EE] bg-white px-2.5 py-2 text-xs text-[#1F122B] focus:border-[#9333EA] focus:outline-none"
                      >
                        {CUSTOMER_SECURITY_QUESTIONS.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </select>
                      <input
                        id="customer-signup-security-answer"
                        type="text"
                        value={signupSecurityAnswer}
                        onChange={(e) => setSignupSecurityAnswer(e.target.value)}
                        placeholder="Your secret answer (optional)"
                        className="w-full rounded-xl border border-[#E6D9EE] bg-white px-3 py-2 text-xs text-[#1F122B] focus:border-[#9333EA] focus:outline-none"
                      />
                    </div>
                  )}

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
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => switchAuthView('login')}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6D28D9] hover:text-[#DB2777] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Log In</span>
                    </button>
                    <span className="text-[11px] font-semibold text-[#6B5B7B]">
                      {forgotStage === 'lookup'
                        ? 'Step 1 of 2 • Find Account'
                        : forgotStage === 'non_email_verify'
                          ? 'Step 2 of 2 • Mobile Verification'
                          : 'Step 2 of 2 • OTP & New Password'}
                    </span>
                  </div>

                  {forgotStage === 'lookup' ? (
                    <form
                      onSubmit={handleForgotLookupAndSendOtp}
                      noValidate
                      className="space-y-3.5"
                    >
                      <div>
                        <label
                          htmlFor="customer-reset-identifier"
                          className="block text-xs font-semibold text-[#4A3B59] mb-1"
                        >
                          Registered 10-Digit Phone Number or Linked Email{' '}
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
                            placeholder="10-digit mobile number or linked email"
                            className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                          />
                        </div>
                        <p className="text-[11px] text-[#6B5B7B] mt-1.5 leading-relaxed">
                          If your account has a linked Gmail/email, we will send a 6-digit Email OTP. Otherwise, we will verify your registered mobile number and account details.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={authBusy || signingIn}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 px-4 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {authBusy ? 'Checking Account...' : 'Continue Password Reset'}
                        </span>
                      </button>
                    </form>
                  ) : forgotStage === 'non_email_verify' ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#6B5B7B]">
                            No email linked • Mobile verification
                          </div>
                          <div className="text-xs font-bold font-mono-num text-[#6D28D9] truncate">
                            {forgotMaskedPhone || '+91 Registered Mobile'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => {
                            setError('');
                            setSuccessMessage('');
                            setForgotStage('lookup');
                          }}
                          className="text-[11px] font-bold text-[#6B5B7B] hover:text-[#1F122B] hover:underline cursor-pointer"
                        >
                          Change
                        </button>
                      </div>

                      {forgotIsLocked ? (
                        <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-4 space-y-2.5 text-xs text-[#9F1239]">
                          <p className="font-semibold">
                            Too many failed verification attempts. Please wait{' '}
                            {forgotLockMinutes || 15} minute
                            {(forgotLockMinutes || 15) === 1 ? '' : 's'} before trying again, or message store support directly.
                          </p>
                          <a
                            href={buildForgotPasswordWhatsAppUrl(forgotPhone10)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3 py-2 text-xs font-bold text-[#BE123C] hover:bg-[#FFF5F7]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Message Store Support on WhatsApp</span>
                          </a>
                        </div>
                      ) : forgotSupportSubmitted ? (
                        <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-3 text-xs text-[#166534]">
                          <p className="leading-relaxed">
                            Your password recovery request has been logged in Glamour Galleria Support for your registered mobile number. You can also send it on WhatsApp for faster verification.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={
                                forgotSupportWhatsappUrl ||
                                buildForgotPasswordWhatsAppUrl(
                                  forgotVerifyPhone || forgotPhone10,
                                  forgotVerifyFullName
                                )
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white hover:opacity-95"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Chat on Store WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => switchAuthView('login')}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-bold text-[#15803D] cursor-pointer"
                            >
                              <span>Back to Log In</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <form
                          onSubmit={handleNonEmailVerifyAndResetSubmit}
                          noValidate
                          className="space-y-3"
                        >
                          <div>
                            <label
                              htmlFor="customer-forgot-verify-phone"
                              className="block text-xs font-semibold text-[#4A3B59] mb-1"
                            >
                              Confirm Registered 10-Digit Mobile Number{' '}
                              <span className="text-[#DB2777]">*</span>
                            </label>
                            <div className="flex items-stretch rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                              <span className="inline-flex items-center gap-1.5 px-3 bg-[#F6EFFA] border-r border-[#E6D9EE] text-xs font-mono-num font-bold text-[#6D28D9] select-none shrink-0">
                                <Phone className="w-3.5 h-3.5 text-[#9333EA]" />
                                <span>+91</span>
                              </span>
                              <input
                                id="customer-forgot-verify-phone"
                                type="tel"
                                inputMode="numeric"
                                maxLength={14}
                                value={forgotVerifyPhone}
                                onChange={(e) => setForgotVerifyPhone(e.target.value)}
                                placeholder="Enter your 10-digit mobile number"
                                className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-mono-num text-[#1F122B] focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="customer-forgot-verify-name"
                              className="block text-xs font-semibold text-[#4A3B59] mb-1"
                            >
                              Registered Full Name <span className="text-[#DB2777]">*</span>
                            </label>
                            <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                              <span className="pl-3 text-[#9333EA] shrink-0">
                                <User className="w-4 h-4" />
                              </span>
                              <input
                                id="customer-forgot-verify-name"
                                type="text"
                                value={forgotVerifyFullName}
                                onChange={(e) => setForgotVerifyFullName(e.target.value)}
                                placeholder="Exact full name saved on your account"
                                className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                              />
                            </div>
                          </div>

                          {forgotHasSecurityQuestion ? (
                            <div>
                              <label
                                htmlFor="customer-forgot-verify-sec-answer"
                                className="block text-xs font-semibold text-[#4A3B59] mb-1"
                              >
                                Security Question: {forgotSecurityQuestionLabel}{' '}
                                <span className="text-[#DB2777]">*</span>
                              </label>
                              <input
                                id="customer-forgot-verify-sec-answer"
                                type="text"
                                value={forgotVerifySecurityAnswer}
                                onChange={(e) =>
                                  setForgotVerifySecurityAnswer(e.target.value)
                                }
                                placeholder="Enter your security answer"
                                className="w-full rounded-xl border border-[#D8B4FE] bg-[#FDFBFE] px-3.5 py-2.5 text-sm text-[#1F122B] focus:border-[#7E22CE] focus:bg-white focus:outline-none"
                              />
                            </div>
                          ) : forgotHasPinCode || forgotHasCity || forgotHasRecentOrder ? (
                            <div>
                              <label
                                htmlFor="customer-forgot-verify-detail"
                                className="block text-xs font-semibold text-[#4A3B59] mb-1"
                              >
                                Account Verification Check{' '}
                                <span className="text-[#DB2777]">*</span>
                              </label>
                              <input
                                id="customer-forgot-verify-detail"
                                type="text"
                                value={forgotVerifyAccountDetail}
                                onChange={(e) =>
                                  setForgotVerifyAccountDetail(e.target.value)
                                }
                                placeholder={
                                  [
                                    forgotHasPinCode ? '6-digit PIN code' : '',
                                    forgotHasCity ? 'Delivery city' : '',
                                    forgotHasRecentOrder ? 'Order number (GG-...)' : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' or ') || 'Saved PIN code, city, or order number'
                                }
                                className="w-full rounded-xl border border-[#D8B4FE] bg-[#FDFBFE] px-3.5 py-2.5 text-sm text-[#1F122B] focus:border-[#7E22CE] focus:bg-white focus:outline-none"
                              />
                              <p className="text-[11px] text-[#6B5B7B] mt-1">
                                Enter{' '}
                                {[
                                  forgotHasPinCode ? 'your saved delivery PIN code' : '',
                                  forgotHasCity ? 'your delivery city' : '',
                                  forgotHasRecentOrder ? 'a recent order number' : '',
                                ]
                                  .filter(Boolean)
                                  .join(', or ')}{' '}
                                to verify ownership.
                              </p>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-[#E9D5FF] bg-[#FDF9FC] px-3.5 py-2.5 text-[11px] text-[#5B4B6B] leading-relaxed">
                              No email, security question, saved address, or orders are on this account yet. Confirm your registered mobile number &amp; full name to send a verification request to Glamour Galleria Support.
                            </div>
                          )}

                          {(forgotHasSecurityQuestion ||
                            forgotHasPinCode ||
                            forgotHasCity ||
                            forgotHasRecentOrder) && (
                            <>
                              <div>
                                <label
                                  htmlFor="customer-forgot-nonemail-new-password"
                                  className="block text-xs font-semibold text-[#4A3B59] mb-1"
                                >
                                  New Password <span className="text-[#DB2777]">*</span>{' '}
                                  <span className="text-[11px] font-normal text-[#6B5B7B]">
                                    (min 6 characters)
                                  </span>
                                </label>
                                <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                                  <span className="pl-3 text-[#9333EA] shrink-0">
                                    <Lock className="w-4 h-4" />
                                  </span>
                                  <input
                                    id="customer-forgot-nonemail-new-password"
                                    type={showForgotPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    value={forgotNewPassword}
                                    onChange={(e) => setForgotNewPassword(e.target.value)}
                                    placeholder="At least 6 characters"
                                    className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowForgotPassword((prev) => !prev)}
                                    aria-label={
                                      showForgotPassword ? 'Hide password' : 'Show password'
                                    }
                                    className="px-3 py-2.5 text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer shrink-0"
                                  >
                                    {showForgotPassword ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor="customer-forgot-nonemail-confirm-password"
                                  className="block text-xs font-semibold text-[#4A3B59] mb-1"
                                >
                                  Confirm New Password <span className="text-[#DB2777]">*</span>
                                </label>
                                <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                                  <span className="pl-3 text-[#9333EA] shrink-0">
                                    <Lock className="w-4 h-4" />
                                  </span>
                                  <input
                                    id="customer-forgot-nonemail-confirm-password"
                                    type={showForgotPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    value={forgotConfirmPassword}
                                    onChange={(e) =>
                                      setForgotConfirmPassword(e.target.value)
                                    }
                                    placeholder="Re-enter your new password"
                                    className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                                  />
                                </div>
                              </div>
                            </>
                          )}

                          <button
                            type="submit"
                            disabled={authBusy || signingIn}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 px-4 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {authBusy
                                ? 'Verifying...'
                                : forgotHasSecurityQuestion ||
                                    forgotHasPinCode ||
                                    forgotHasCity ||
                                    forgotHasRecentOrder
                                  ? 'Verify Account & Reset Password'
                                  : 'Submit Recovery Verification Request'}
                            </span>
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={handleForgotVerifyAndResetSubmit}
                      noValidate
                      className="space-y-3"
                    >
                      <div className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#6B5B7B]">
                            OTP sent to recovery email
                          </div>
                          <div className="text-xs font-bold text-[#6D28D9] truncate">
                            {forgotMaskedEmail || forgotRecoveryEmail}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={authBusy || forgotCooldownSec > 0}
                            onClick={handleResendForgotOtp}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D8B4FE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer disabled:opacity-55"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>
                              {forgotCooldownSec > 0
                                ? `Resend (${forgotCooldownSec}s)`
                                : 'Resend OTP'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => {
                              setError('');
                              setSuccessMessage('');
                              setForgotStage('lookup');
                            }}
                            className="text-[11px] font-bold text-[#6B5B7B] hover:text-[#1F122B] hover:underline cursor-pointer"
                          >
                            Change
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="customer-forgot-otp-code"
                          className="block text-xs font-semibold text-[#4A3B59] mb-1"
                        >
                          6-Digit Email OTP <span className="text-[#DB2777]">*</span>{' '}
                          <span className="text-[11px] font-normal text-[#6B5B7B]">
                            (10 min limit • max 5 attempts)
                          </span>
                        </label>
                        <input
                          id="customer-forgot-otp-code"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          autoComplete="one-time-code"
                          value={forgotOtpCode}
                          onChange={(e) => {
                            setError('');
                            setForgotOtpCode(
                              sanitizeNumericInput(e.target.value, {
                                allowDecimal: false,
                              }).slice(0, 6)
                            );
                          }}
                          placeholder="Enter 6-digit OTP"
                          className="w-full rounded-xl border border-[#D8B4FE] bg-[#FDFBFE] px-3.5 py-2.5 text-sm font-mono-num tracking-[0.25em] text-[#1F122B] focus:border-[#7E22CE] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="customer-forgot-new-password"
                          className="block text-xs font-semibold text-[#4A3B59] mb-1"
                        >
                          New Password <span className="text-[#DB2777]">*</span>{' '}
                          <span className="text-[11px] font-normal text-[#6B5B7B]">
                            (min 6 characters)
                          </span>
                        </label>
                        <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                          <span className="pl-3 text-[#9333EA] shrink-0">
                            <Lock className="w-4 h-4" />
                          </span>
                          <input
                            id="customer-forgot-new-password"
                            type={showForgotPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={forgotNewPassword}
                            onChange={(e) => setForgotNewPassword(e.target.value)}
                            placeholder="At least 6 characters"
                            className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowForgotPassword((prev) => !prev)}
                            aria-label={
                              showForgotPassword ? 'Hide password' : 'Show password'
                            }
                            className="px-3 py-2.5 text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer shrink-0"
                          >
                            {showForgotPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="customer-forgot-confirm-password"
                          className="block text-xs font-semibold text-[#4A3B59] mb-1"
                        >
                          Confirm New Password <span className="text-[#DB2777]">*</span>
                        </label>
                        <div className="flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                          <span className="pl-3 text-[#9333EA] shrink-0">
                            <Lock className="w-4 h-4" />
                          </span>
                          <input
                            id="customer-forgot-confirm-password"
                            type={showForgotPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={forgotConfirmPassword}
                            onChange={(e) => setForgotConfirmPassword(e.target.value)}
                            placeholder="Re-enter your new password"
                            className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-sm text-[#1F122B] focus:outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={authBusy || signingIn}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 px-4 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {authBusy
                            ? 'Verifying & Updating...'
                            : 'Verify OTP & Update Password'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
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

              {allowGuestMode && authView !== 'forgot' && (
                <div className="pt-2 border-t border-[#EFE2F5]">
                  {guestNameStepOpen && !savedDeviceGuest ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!guestNameInput.trim()) {
                          setError('Please enter your name first to continue as Guest.');
                          return;
                        }
                        void handleGuestContinue(guestNameInput);
                      }}
                      className="space-y-2.5 rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] p-3"
                    >
                      <label className="block text-xs font-bold text-[#4C1D95]">
                        Your Guest Display Name
                        <input
                          type="text"
                          autoFocus
                          maxLength={60}
                          value={guestNameInput}
                          onChange={(e) => setGuestNameInput(e.target.value)}
                          placeholder="Enter your name"
                          className="mt-1.5 w-full rounded-lg border border-[#D8B4FE] bg-white px-3 py-2 text-sm text-[#1F122B] focus:outline-none focus:ring-2 focus:ring-[#9333EA]"
                        />
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={guestBusy}
                          onClick={() => {
                            setGuestNameStepOpen(false);
                            setError('');
                          }}
                          className="rounded-lg border border-[#D8B4FE] bg-white px-3 py-2 text-xs font-semibold text-[#6D28D9] cursor-pointer disabled:opacity-60"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={guestBusy}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                        >
                          <UserCheck className="w-4 h-4 shrink-0" />
                          <span>
                            {guestBusy ? 'Entering...' : 'Continue as Guest'}
                          </span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={signingIn || authBusy || guestBusy}
                        onClick={() => void handleGuestContinue()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] hover:bg-[#F3E8FF] hover:border-[#9333EA] py-2.5 px-5 text-sm font-bold text-[#6D28D9] transition-all cursor-pointer disabled:opacity-60"
                      >
                        <User className="w-4 h-4 shrink-0" />
                        <span>
                          {guestBusy
                            ? 'Opening Guest Account...'
                            : savedDeviceGuest?.name
                              ? `Guest (${savedDeviceGuest.name})`
                              : 'Continue as Guest'}
                        </span>
                      </button>
                      <p className="text-[11px] text-center text-[#6B5B7B] mt-1.5 leading-relaxed">
                        {savedDeviceGuest?.name
                          ? 'Re-enter your saved device Guest account with all chats & profile kept intact.'
                          : 'Enter your name to start GG MESSAGE right away — no phone or email needed.'}
                      </p>
                    </>
                  )}
                </div>
              )}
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
