import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  User,
  UserCheck,
} from 'lucide-react';
import { Client } from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  ASIAN_COUNTRY_CODES,
  normalizeAsianPhone,
  parseAsianPhoneParts,
  resizeImageFileToDataUrl,
  validateGuestDisplayName,
} from '../utils/calculations';
import { uploadMediaToCloudinary } from '../utils/cloudinary';
import {
  maskEmailForDisplay,
  normalizeRecoveryEmail,
} from '../utils/customerPhoneAuth';
import { requestNativeSimPhoneNumber } from '../utils/nativeAndroidBridge';
import { CustomerAvatar } from './CustomerAvatar';

interface GgPhoneAuthFlowProps {
  onAuthenticated: (client: Client) => void;
  onBack?: () => void;
  accent?: 'teal' | 'purple';
  autoDetectSim?: boolean;
}

function dataUrlToFile(dataUrl: string, fileName: string): File {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mime });
}

export const GgPhoneAuthFlow: React.FC<GgPhoneAuthFlowProps> = ({
  onAuthenticated,
  onBack,
  accent = 'teal',
  autoDetectSim = true,
}) => {
  const [step, setStep] = useState<'phone' | 'email_otp' | 'name' | 'photo'>('phone');
  const [countryCode, setCountryCode] = useState<string>('+91');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [fullPhone, setFullPhone] = useState<string>('');
  const [detectingSim, setDetectingSim] = useState<boolean>(false);
  const [simAutoFilledNote, setSimAutoFilledNote] = useState<string>('');

  const [existingClient, setExistingClient] = useState<Client | null>(null);
  const [nameInput, setNameInput] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [otpSession, setOtpSession] = useState<{
    otpId: string;
    email: string;
    challengeToken: string;
    resendAvailableAt: string;
  } | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');
  const [otpCooldownSec, setOtpCooldownSec] = useState<number>(0);
  const [resendingOtp, setResendingOtp] = useState<boolean>(false);
  const [verifiedLoginOtpId, setVerifiedLoginOtpId] = useState<string>('');

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const isTeal = accent === 'teal';
  const primaryBtnClass = isTeal
    ? 'bg-[#0F4C5C] hover:bg-[#0c3e4b] text-white'
    : 'bg-gradient-to-r from-[#DB2777] to-[#7E22CE] hover:opacity-95 text-white';
  const focusClass = isTeal
    ? 'focus-within:border-[#0F4C5C] focus:border-[#0F4C5C] focus:ring-[#0F4C5C]'
    : 'focus-within:border-[#9333EA] focus:border-[#9333EA] focus:ring-[#9333EA]';
  const badgeClass = isTeal
    ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F4C5C]'
    : 'bg-[#FAF5FF] border-[#E9D5FF] text-[#6D28D9]';

  useEffect(() => {
    if (!autoDetectSim) return;
    let active = true;
    setDetectingSim(true);
    void requestNativeSimPhoneNumber()
      .then((rawSimPhone) => {
        if (!active || !rawSimPhone) return;
        const parsed = parseAsianPhoneParts(rawSimPhone);
        if (parsed.nationalNumber.replace(/\D/g, '').length >= 6) {
          setCountryCode(parsed.dialCode);
          setPhoneInput((prev) => (prev.trim() ? prev : parsed.nationalNumber));
          setSimAutoFilledNote('Detected from SIM — edit anytime');
        }
      })
      .finally(() => {
        if (active) setDetectingSim(false);
      });
    return () => {
      active = false;
    };
  }, [autoDetectSim]);

  useEffect(() => {
    if (!otpSession?.resendAvailableAt) {
      setOtpCooldownSec(0);
      return;
    }
    const updateRemaining = () => {
      const targetMs = Date.parse(otpSession.resendAvailableAt);
      if (Number.isNaN(targetMs)) {
        setOtpCooldownSec(0);
        return;
      }
      setOtpCooldownSec(Math.max(0, Math.ceil((targetMs - Date.now()) / 1000)));
    };
    updateRemaining();
    const id = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(id);
  }, [otpSession?.resendAvailableAt]);

  const sendLoginOtpToKycEmail = async (kycEmail: string) => {
    const cleanEmail = normalizeRecoveryEmail(kycEmail);
    const res = await api.sendEmailOtp(cleanEmail, 'gg_phone_login');
    setOtpSession({
      otpId: res.otpId,
      email: res.email,
      challengeToken: res.challengeToken,
      resendAvailableAt: res.resendAvailableAt,
    });
    setOtpInput('');
    setVerifiedLoginOtpId('');
  };

  const handlePhoneContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const check = normalizeAsianPhone(phoneInput, countryCode);
    if (!check.valid) {
      setError(check.error || 'Please enter a valid mobile number.');
      return;
    }

    setBusy(true);
    try {
      const normalized = check.formatted;
      setFullPhone(normalized);
      const matched = await api.lookupClientByFullPhone(normalized);
      setExistingClient(matched);
      setVerifiedLoginOtpId('');
      setOtpSession(null);
      setOtpInput('');

      if (matched) {
        setNameInput(String(matched.name || '').trim());
        setPhotoUrl(String(matched.profilePhotoDataUrl || '').trim());
      } else {
        setNameInput('');
        setPhotoUrl('');
      }

      if (matched && matched.kycVerified && matched.kycEmail?.trim()) {
        await sendLoginOtpToKycEmail(matched.kycEmail);
        setStep('email_otp');
      } else {
        setStep('name');
      }
    } catch (err: unknown) {
      setError(
        formatApiError(err, 'Could not verify your mobile number. Please try again.')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResendLoginOtp = async () => {
    const targetEmail = otpSession?.email || existingClient?.kycEmail || '';
    if (!targetEmail || resendingOtp || busy || otpCooldownSec > 0) return;
    setError('');
    setResendingOtp(true);
    try {
      await sendLoginOtpToKycEmail(targetEmail);
    } catch (err: unknown) {
      setError(
        formatApiError(err, 'Could not resend OTP. Please wait a moment and retry.')
      );
    } finally {
      setResendingOtp(false);
    }
  };

  const handleVerifyEmailOtpContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!otpSession || !existingClient) {
      setError('Verification session expired. Please enter your phone number again.');
      return;
    }
    const cleanCode = otpInput.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Please enter the 6-digit OTP sent to your verified email.');
      return;
    }

    setBusy(true);
    try {
      const verified = await api.verifyEmailOtp({
        otpId: otpSession.otpId,
        email: otpSession.email,
        purpose: 'gg_phone_login',
        code: cleanCode,
        challengeToken: otpSession.challengeToken,
      });
      setVerifiedLoginOtpId(verified.otpId);

      const existingName = String(existingClient.name || '').trim();
      const nameCheck = validateGuestDisplayName(existingName, 'Name');
      if (nameCheck.valid) {
        const client = await api.completePhoneSignInOrRegister({
          fullPhone,
          name: nameCheck.cleaned,
          profilePhotoDataUrl: String(existingClient.profilePhotoDataUrl || '').trim(),
          existingClientId: existingClient.id,
          kycLoginOtpId: verified.otpId,
        });
        onAuthenticated(client);
        return;
      }

      setStep('name');
    } catch (err: unknown) {
      setError(
        formatApiError(err, 'Invalid or expired OTP. Please check your email and try again.')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleNameContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const check = validateGuestDisplayName(nameInput, 'Name');
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setNameInput(check.cleaned);
    setStep('photo');
  };

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    setUploadProgress(0);
    try {
      const compressedDataUrl = await resizeImageFileToDataUrl(file, 800, {
        quality: 0.86,
      });
      const compressedFile = dataUrlToFile(
        compressedDataUrl,
        `gg-profile-${Date.now()}.jpg`
      );
      const uploaded = await uploadMediaToCloudinary(compressedFile, {
        role: 'customer',
        folder: 'glamour-galleria/gg-profile-photos',
        relatedEntityType: 'gg_chat',
        relatedEntityId: existingClient?.id || fullPhone || 'phone-auth',
        uploadedByUid: existingClient?.id,
        allowedTypes: ['image'],
        onProgress: (pct) => setUploadProgress(pct),
      });
      setPhotoUrl(uploaded.secureUrl);
    } catch (err: unknown) {
      setError(
        formatApiError(err, 'Could not upload profile photo. Please try again.')
      );
    } finally {
      setUploadingPhoto(false);
      setUploadProgress(null);
    }
  };

  const finalizeSignIn = async (selectedPhotoUrl?: string) => {
    setError('');
    if (uploadingPhoto || busy) return;
    setBusy(true);
    try {
      const client = await api.completePhoneSignInOrRegister({
        fullPhone,
        name: nameInput,
        profilePhotoDataUrl:
          selectedPhotoUrl !== undefined ? selectedPhotoUrl : photoUrl,
        existingClientId: existingClient?.id,
        kycLoginOtpId: verifiedLoginOtpId || undefined,
      });
      onAuthenticated(client);
    } catch (err: unknown) {
      setError(
        formatApiError(err, 'Could not complete sign in. Please try again.')
      );
    } finally {
      setBusy(false);
    }
  };

  const requiresKycStep = Boolean(
    existingClient?.kycVerified && existingClient?.kycEmail?.trim()
  );

  return (
    <div className="w-full rounded-2xl border border-[#E5E7EB] bg-white p-4 text-left space-y-3.5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {(onBack || step !== 'phone') && (
            <button
              type="button"
              disabled={busy || uploadingPhoto || resendingOtp}
              onClick={() => {
                setError('');
                if (step === 'photo') {
                  setStep('name');
                } else if (step === 'name') {
                  if (requiresKycStep && !verifiedLoginOtpId) {
                    setStep('email_otp');
                  } else {
                    setOtpSession(null);
                    setVerifiedLoginOtpId('');
                    setStep('phone');
                  }
                } else if (step === 'email_otp') {
                  setOtpSession(null);
                  setOtpInput('');
                  setVerifiedLoginOtpId('');
                  setStep('phone');
                } else {
                  onBack?.();
                }
              }}
              aria-label="Back"
              className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer shrink-0 disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#111b21] truncate">
              {step === 'phone'
                ? 'Sign In / Register'
                : step === 'email_otp'
                  ? 'Verify KYC Email OTP'
                  : step === 'name'
                    ? 'Confirm Your Name'
                    : 'Profile Photo'}
            </h3>
            <p className="text-[11px] text-[#667781] truncate">
              {step === 'phone'
                ? 'Step 1 of 3 · Mobile Number'
                : step === 'email_otp'
                  ? '2-Step KYC Protection · Email OTP'
                  : step === 'name'
                    ? 'Step 2 of 3 · Display Name'
                    : 'Step 3 of 3 · Photo (Optional)'}
            </p>
          </div>
        </div>
        {fullPhone && step !== 'phone' && (
          <button
            type="button"
            disabled={busy || uploadingPhoto || resendingOtp}
            onClick={() => {
              setError('');
              setOtpSession(null);
              setOtpInput('');
              setVerifiedLoginOtpId('');
              setStep('phone');
            }}
            className={`rounded-lg border px-2 py-1 text-[10px] font-mono-num font-bold cursor-pointer ${badgeClass}`}
          >
            {fullPhone}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs font-medium text-[#BE123C]">
          {error}
        </div>
      )}

      {step === 'phone' && (
        <form onSubmit={handlePhoneContinue} noValidate className="space-y-3">
          <div>
            <label
              htmlFor="gg-phone-auth-country"
              className="block text-xs font-semibold text-[#374151] mb-1"
            >
              Country Code
            </label>
            <select
              id="gg-phone-auth-country"
              value={countryCode}
              onChange={(e) => {
                setCountryCode(e.target.value);
                setSimAutoFilledNote('');
              }}
              className={`w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 py-2.5 text-sm font-semibold text-[#111b21] focus:bg-white focus:outline-none ${focusClass}`}
            >
              {ASIAN_COUNTRY_CODES.map((c) => (
                <option key={`${c.iso}-${c.dialCode}`} value={c.dialCode}>
                  {c.name} ({c.dialCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="gg-phone-auth-number"
                className="block text-xs font-semibold text-[#374151]"
              >
                Mobile Number
              </label>
              {detectingSim ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F4C5C]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Checking SIM...</span>
                </span>
              ) : (
                simAutoFilledNote && (
                  <span className="text-[10px] font-semibold text-[#047857]">
                    {simAutoFilledNote}
                  </span>
                )
              )}
            </div>
            <div
              className={`flex items-stretch rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] overflow-hidden focus-within:bg-white ${focusClass}`}
            >
              <span className="inline-flex items-center gap-1.5 px-3 bg-[#F3F4F6] border-r border-[#D1D5DB] text-xs font-mono-num font-bold text-[#111b21] shrink-0">
                <Phone className="w-3.5 h-3.5 text-[#0F4C5C]" />
                <span>{countryCode}</span>
              </span>
              <input
                id="gg-phone-auth-number"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={15}
                value={phoneInput}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim().startsWith('+')) {
                    const parsed = parseAsianPhoneParts(val);
                    setCountryCode(parsed.dialCode);
                    setPhoneInput(parsed.nationalNumber);
                  } else {
                    setPhoneInput(val);
                  }
                }}
                placeholder={countryCode === '+880' ? '1712345678' : '9876543210'}
                className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-mono-num text-[#111b21] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs cursor-pointer disabled:opacity-60 ${primaryBtnClass}`}
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>{busy ? 'Checking...' : 'Continue'}</span>
          </button>
        </form>
      )}

      {step === 'email_otp' && (
        <form onSubmit={handleVerifyEmailOtpContinue} noValidate className="space-y-3">
          <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0C4A6E]">
              <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span>KYC Security Check</span>
            </div>
            <p className="text-[11px] text-[#0369A1] leading-relaxed">
              We sent a 6-digit login OTP to your verified email{' '}
              <span className="font-mono-num font-bold">
                {maskEmailForDisplay(otpSession?.email || existingClient?.kycEmail || '')}
              </span>
              . Enter the code below to sign in.
            </p>
          </div>

          <div>
            <label
              htmlFor="gg-phone-auth-email-otp"
              className="block text-xs font-semibold text-[#374151] mb-1"
            >
              6-Digit Email OTP
            </label>
            <div
              className={`flex items-center rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] overflow-hidden focus-within:bg-white ${focusClass}`}
            >
              <span className="pl-3 text-[#0F4C5C] shrink-0">
                <Mail className="w-4 h-4" />
              </span>
              <input
                id="gg-phone-auth-email-otp"
                type="text"
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit OTP"
                className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-mono-num tracking-widest text-[#111b21] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={resendingOtp || busy || otpCooldownSec > 0}
              onClick={() => void handleResendLoginOtp()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] cursor-pointer disabled:opacity-50"
            >
              {resendingOtp ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>
                {resendingOtp
                  ? 'Sending...'
                  : otpCooldownSec > 0
                    ? `Resend OTP (${otpCooldownSec}s)`
                    : 'Resend OTP'}
              </span>
            </button>
          </div>

          <button
            type="submit"
            disabled={busy || resendingOtp || otpInput.trim().length < 6}
            className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs cursor-pointer disabled:opacity-60 ${primaryBtnClass}`}
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>{busy ? 'Verifying...' : 'Verify & Sign In'}</span>
          </button>
        </form>
      )}

      {step === 'name' && (
        <form onSubmit={handleNameContinue} noValidate className="space-y-3">
          {existingClient ? (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs font-semibold text-[#15803D]">
              Account found! Confirm or update your name to continue.
            </div>
          ) : (
            <div className={`rounded-xl border px-3 py-2 text-xs font-semibold ${badgeClass}`}>
              New number — enter your name to create your GG MESSAGE ID.
            </div>
          )}

          <div>
            <label
              htmlFor="gg-phone-auth-name"
              className="block text-xs font-semibold text-[#374151] mb-1"
            >
              Your Name
            </label>
            <div
              className={`flex items-center rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] overflow-hidden focus-within:bg-white ${focusClass}`}
            >
              <span className="pl-3 text-[#0F4C5C] shrink-0">
                <User className="w-4 h-4" />
              </span>
              <input
                id="gg-phone-auth-name"
                type="text"
                autoFocus
                autoComplete="name"
                maxLength={60}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Enter your full name"
                className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm text-[#111b21] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs cursor-pointer disabled:opacity-60 ${primaryBtnClass}`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Continue</span>
          </button>
        </form>
      )}

      {step === 'photo' && (
        <div className="space-y-3.5">
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <CustomerAvatar
              photoDataUrl={photoUrl}
              name={nameInput || 'Customer'}
              size={60}
            />
            <div className="flex-1 min-w-0 space-y-1">
              <div className="text-xs font-bold text-[#111b21] truncate">
                {nameInput}
              </div>
              <div className="text-[11px] font-mono-num text-[#667781] truncate">
                {fullPhone}
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {uploadingPhoto
                    ? uploadProgress !== null
                      ? `Uploading ${uploadProgress}%...`
                      : 'Compressing...'
                    : photoUrl
                      ? 'Change Photo'
                      : 'Upload Photo'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingPhoto || busy}
                  onChange={(e) => void handlePhotoFileChange(e)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={uploadingPhoto || busy}
              onClick={() => void finalizeSignIn()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] cursor-pointer disabled:opacity-60"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Skip</span>
            </button>
            <button
              type="button"
              disabled={uploadingPhoto || busy}
              onClick={() => void finalizeSignIn(photoUrl)}
              className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs cursor-pointer disabled:opacity-60 ${primaryBtnClass}`}
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{busy ? 'Entering...' : 'Continue'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
