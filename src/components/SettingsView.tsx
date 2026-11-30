import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CreditCard,
  Crown,
  Download,
  Eye,
  FileSpreadsheet,
  Image as ImageIcon,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AdminAccessAccount,
  AdminAccountPermissions,
  AdminPanelControlConfig,
  AdminPaymentSettings,
  BusinessSettings,
  WorkspaceData,
} from '../types/business';
import {
  DEFAULT_ADMIN_PAYMENT_SETTINGS,
  DEFAULT_ADMIN_UPI_ID,
  DEFAULT_FULL_ADMIN_PERMISSIONS,
  DEFAULT_SETTINGS,
  DEFAULT_VIEW_ONLY_PERMISSIONS,
  isMasterAdminEmail,
  mergeAdminPaymentSettings,
  normalizeAdminPanelControl,
  normalizeAdminPermissions,
  normalizeIndianPhone,
  todayIsoDate,
  validateGmailAddress,
} from '../utils/calculations';
import {
  getOptimizedMediaUrl,
  uploadMediaToCloudinary,
} from '../utils/cloudinary';
import { isValidSheetsWebhookUrl } from '../utils/sheetsSync';
import { DEFAULT_BACKGROUND_IMAGE_PATH } from './AppBackground';
import { BrandLogo } from './BrandLogo';
import { ConfirmModal } from './ConfirmModal';

interface SettingsViewProps {
  workspace: WorkspaceData;
  paymentSettings?: AdminPaymentSettings;
  adminEmail?: string;
  isMasterAdmin?: boolean;
  readOnly?: boolean;
  onBack: () => void;
  onSaveSettings: (next: BusinessSettings) => Promise<void>;
  onSavePaymentSettings?: (next: AdminPaymentSettings) => Promise<void>;
  onSaveAdminPanelControl?: (next: AdminPanelControlConfig) => Promise<void>;
  onRestoreBackup: (data: WorkspaceData) => Promise<void>;
  onSignOut?: () => void | Promise<void>;
}

const ADMIN_PERMISSION_OPTIONS: Array<{
  key: Exclude<keyof AdminAccountPermissions, 'viewOnly'>;
  label: string;
}> = [
  { key: 'manageOrders', label: 'Orders & Delivery' },
  { key: 'manageClientsAndBilling', label: 'Clients & Billing' },
  { key: 'manageProducts', label: 'Product Listing' },
  { key: 'manageSellerHub', label: 'Seller Hub & Boosts' },
  { key: 'manageSupportAndMail', label: 'Support Chat & GG Mail' },
  { key: 'manageStoreControls', label: 'Storefront & Settings' },
  { key: 'allowDelete', label: 'Allow Delete Actions' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  workspace,
  paymentSettings,
  adminEmail,
  isMasterAdmin: isMasterAdminProp,
  readOnly = false,
  onBack,
  onSaveSettings,
  onSavePaymentSettings,
  onSaveAdminPanelControl,
  onRestoreBackup,
  onSignOut,
}) => {
  const isMasterAdmin =
    typeof isMasterAdminProp === 'boolean'
      ? isMasterAdminProp
      : isMasterAdminEmail(adminEmail);
  const [draft, setDraft] = useState<BusinessSettings>(workspace.settings);
  const [paymentDraft, setPaymentDraft] = useState<AdminPaymentSettings>(() =>
    mergeAdminPaymentSettings(
      paymentSettings || workspace.paymentSettings,
      workspace.settings
    )
  );
  const [saving, setSaving] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [webhookUrlInput, setWebhookUrlInput] = useState(
    workspace.settings.googleSheetsWebhookUrl || ''
  );
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<
    'logo' | 'background' | 'qr' | null
  >(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Admin Panel Control state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPerms, setNewAdminPerms] = useState<AdminAccountPermissions>({
    ...DEFAULT_VIEW_ONLY_PERMISSIONS,
  });
  const [editingPermEmail, setEditingPermEmail] = useState<string | null>(null);
  const [editingPermsDraft, setEditingPermsDraft] =
    useState<AdminAccountPermissions>({ ...DEFAULT_FULL_ADMIN_PERMISSIONS });
  const [savingAdminControl, setSavingAdminControl] = useState(false);
  const [deleteAdminTarget, setDeleteAdminTarget] =
    useState<AdminAccessAccount | null>(null);

  // Restore confirmation
  const [pendingRestore, setPendingRestore] = useState<WorkspaceData | null>(null);

  useEffect(() => {
    const mergedPayment = mergeAdminPaymentSettings(
      paymentSettings || workspace.paymentSettings,
      workspace.settings
    );
    setPaymentDraft(mergedPayment);
    setWebhookUrlInput(workspace.settings.googleSheetsWebhookUrl || '');
    setDraft((prev) => ({
      ...prev,
      logoDataUrl: workspace.settings.logoDataUrl || '',
      backgroundImageDataUrl: workspace.settings.backgroundImageDataUrl || '',
      upiId: mergedPayment.upiId,
      upiNumber: mergedPayment.upiNumber,
      bankAccountName: mergedPayment.bankAccountName,
      bankName: mergedPayment.bankName,
      bankAccountNo: mergedPayment.bankAccountNo,
      bankIfscBranch: mergedPayment.bankIfscBranch,
      paymentQrDataUrl: mergedPayment.qrDataUrl,
      viewPanel: workspace.settings.viewPanel,
      highlightConfig: workspace.settings.highlightConfig,
      bangladeshConfig: workspace.settings.bangladeshConfig,
      sellerHubEnabled: workspace.settings.sellerHubEnabled,
      adminPanelControl: workspace.settings.adminPanelControl,
      googleSheetsWebhookUrl: workspace.settings.googleSheetsWebhookUrl || '',
    }));
  }, [
    paymentSettings,
    workspace.paymentSettings,
    workspace.settings.logoDataUrl,
    workspace.settings.backgroundImageDataUrl,
    workspace.settings.upiId,
    workspace.settings.upiNumber,
    workspace.settings.bankAccountName,
    workspace.settings.bankName,
    workspace.settings.bankAccountNo,
    workspace.settings.bankIfscBranch,
    workspace.settings.paymentQrDataUrl,
    workspace.settings.viewPanel,
    workspace.settings.highlightConfig,
    workspace.settings.bangladeshConfig,
    workspace.settings.sellerHubEnabled,
    workspace.settings.adminPanelControl,
    workspace.settings.googleSheetsWebhookUrl,
  ]);

  const adminPanelControl = normalizeAdminPanelControl(
    workspace.settings.adminPanelControl
  );

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((curr) => (curr === msg ? '' : curr)), 2800);
  };

  const persistAdminPanelControl = async (
    nextControl: AdminPanelControlConfig,
    successMsg: string
  ) => {
    if (!isMasterAdmin || !onSaveAdminPanelControl) {
      setError('Only Master Admin (Rahulhaldar.in@gmail.com) can modify Admin Panel Control.');
      return;
    }
    setError('');
    setNotice('');
    setSavingAdminControl(true);
    try {
      await onSaveAdminPanelControl(nextControl);
      showTempNotice(successMsg);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to update Admin Panel Control.'
      );
    } finally {
      setSavingAdminControl(false);
    }
  };

  const handleAddAdminMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMasterAdmin) {
      setError('Only Master Admin can add new Admin Gmails.');
      return;
    }
    const check = validateGmailAddress(newAdminEmail);
    if (!check.valid) {
      setError(check.error || 'Please enter a valid Gmail address.');
      return;
    }
    const cleanEmail = check.email;
    if (
      adminPanelControl.accounts.some(
        (acc) => acc.email.trim().toLowerCase() === cleanEmail
      )
    ) {
      setError(`${cleanEmail} is already in Admin Panel Control.`);
      return;
    }
    const now = new Date().toISOString();
    const newAccount: AdminAccessAccount = {
      id: `adm-${cleanEmail.replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`,
      email: cleanEmail,
      enabled: true,
      isMaster: false,
      permissions: normalizeAdminPermissions(newAdminPerms, false),
      addedAt: now,
      updatedAt: now,
    };
    await persistAdminPanelControl(
      {
        ...adminPanelControl,
        accounts: [...adminPanelControl.accounts, newAccount],
      },
      `Added ${cleanEmail} to Admin Panel Control.`
    );
    setNewAdminEmail('');
    setNewAdminPerms({ ...DEFAULT_VIEW_ONLY_PERMISSIONS });
  };

  const handleToggleAdminAccountStatus = async (account: AdminAccessAccount) => {
    if (!isMasterAdmin || account.isMaster || isMasterAdminEmail(account.email)) {
      return;
    }
    const nextEnabled = !account.enabled;
    const now = new Date().toISOString();
    const nextAccounts = adminPanelControl.accounts.map((acc) =>
      acc.email === account.email
        ? { ...acc, enabled: nextEnabled, updatedAt: now }
        : acc
    );
    await persistAdminPanelControl(
      { ...adminPanelControl, accounts: nextAccounts },
      `${account.email} is now ${nextEnabled ? 'ON (Enabled)' : 'OFF (Disabled)'}.`
    );
  };

  const handleSaveEditedPermissions = async (account: AdminAccessAccount) => {
    if (!isMasterAdmin || account.isMaster || isMasterAdminEmail(account.email)) {
      return;
    }
    const now = new Date().toISOString();
    const normalizedPerms = normalizeAdminPermissions(editingPermsDraft, false);
    const nextAccounts = adminPanelControl.accounts.map((acc) =>
      acc.email === account.email
        ? { ...acc, permissions: normalizedPerms, updatedAt: now }
        : acc
    );
    await persistAdminPanelControl(
      { ...adminPanelControl, accounts: nextAccounts },
      `Permissions updated for ${account.email}.`
    );
    setEditingPermEmail(null);
  };

  const handleConfirmDeleteAdminAccount = async () => {
    if (
      !deleteAdminTarget ||
      !isMasterAdmin ||
      deleteAdminTarget.isMaster ||
      isMasterAdminEmail(deleteAdminTarget.email)
    ) {
      setDeleteAdminTarget(null);
      return;
    }
    const targetEmail = deleteAdminTarget.email;
    const nextAccounts = adminPanelControl.accounts.filter(
      (acc) => acc.email.trim().toLowerCase() !== targetEmail.trim().toLowerCase()
    );
    setDeleteAdminTarget(null);
    await persistAdminPanelControl(
      { ...adminPanelControl, accounts: nextAccounts },
      `Removed ${targetEmail} from Admin Panel Control.`
    );
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (readOnly) {
      setError('Read-Only Access: Uploading logo is disabled for your account.');
      return;
    }
    setError('');
    setUploadingAsset('logo');
    setUploadProgress(1);
    try {
      const record = await uploadMediaToCloudinary(file, {
        role: 'admin',
        appSource: 'ggadminpanel',
        folder: 'ggadminpanel/admin/branding',
        relatedEntityType: 'branding',
        relatedEntityId: 'business_logo',
        uploadedByUid: 'admin',
        allowedTypes: ['image'],
        onProgress: (pct) => setUploadProgress(pct),
      });
      const nextDraft = { ...draft, logoDataUrl: record.secureUrl };
      setDraft(nextDraft);
      await onSaveSettings(nextDraft);
      showTempNotice('Business logo uploaded to Cloudinary and synced across devices.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid logo image file.');
    } finally {
      setUploadingAsset(null);
      setUploadProgress(null);
    }
  };

  const handleResetLogo = async () => {
    if (readOnly) {
      setError('Read-Only Access: Resetting logo is disabled for your account.');
      return;
    }
    setError('');
    setUploadingAsset('logo');
    try {
      const nextDraft = { ...draft, logoDataUrl: '' };
      setDraft(nextDraft);
      await onSaveSettings(nextDraft);
      showTempNotice('Business logo reset to default.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset business logo.');
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleBackgroundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (readOnly) {
      setError('Read-Only Access: Uploading background is disabled for your account.');
      return;
    }
    setError('');
    setUploadingAsset('background');
    setUploadProgress(1);
    try {
      const record = await uploadMediaToCloudinary(file, {
        role: 'admin',
        appSource: 'ggadminpanel',
        folder: 'ggadminpanel/admin/branding',
        relatedEntityType: 'branding',
        relatedEntityId: 'app_background',
        uploadedByUid: 'admin',
        allowedTypes: ['image'],
        onProgress: (pct) => setUploadProgress(pct),
      });
      const nextDraft = { ...draft, backgroundImageDataUrl: record.secureUrl };
      setDraft(nextDraft);
      await onSaveSettings(nextDraft);
      showTempNotice('Background photo uploaded to Cloudinary and synced across devices.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid background image file.');
    } finally {
      setUploadingAsset(null);
      setUploadProgress(null);
    }
  };

  const handleResetBackground = async () => {
    if (readOnly) {
      setError('Read-Only Access: Resetting background is disabled for your account.');
      return;
    }
    setError('');
    setUploadingAsset('background');
    try {
      const nextDraft = { ...draft, backgroundImageDataUrl: '' };
      setDraft(nextDraft);
      await onSaveSettings(nextDraft);
      showTempNotice('Background photo reset to default.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset background photo.');
    } finally {
      setUploadingAsset(null);
    }
  };

  const handlePaymentQrUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (readOnly) {
      setError('Read-Only Access: Uploading QR code is disabled for your account.');
      return;
    }
    setError('');
    setUploadingAsset('qr');
    setUploadProgress(1);
    try {
      const record = await uploadMediaToCloudinary(file, {
        role: 'admin',
        appSource: 'ggadminpanel',
        folder: 'ggadminpanel/admin/payment-qr',
        relatedEntityType: 'payment_qr',
        relatedEntityId: 'admin_qr',
        uploadedByUid: 'admin',
        allowedTypes: ['image'],
        onProgress: (pct) => setUploadProgress(pct),
      });
      setPaymentDraft((prev) => ({ ...prev, qrDataUrl: record.secureUrl }));
      showTempNotice(
        'QR code uploaded to Cloudinary. Click "Save Payment System" to publish live.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Invalid QR code image. Please choose a valid JPG, PNG, or WEBP file.'
      );
    } finally {
      setUploadingAsset(null);
      setUploadProgress(null);
    }
  };

  const handleSavePaymentSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      setError('Read-Only Access: Updating Payment System is disabled for your account.');
      return;
    }
    setError('');
    setNotice('');

    const cleanUpi = (paymentDraft.upiId || '').trim();
    if (cleanUpi.length < 3 || !cleanUpi.includes('@')) {
      setError('Please enter a valid Admin UPI ID (e.g. rahulhaldar189941@axl).');
      return;
    }

    let normalizedUpiNumber = (paymentDraft.upiNumber || '').trim();
    if (normalizedUpiNumber) {
      const upiCheck = normalizeIndianPhone(normalizedUpiNumber);
      if (!upiCheck.valid) {
        setError(`UPI Number: ${upiCheck.error}`);
        return;
      }
      normalizedUpiNumber = upiCheck.formatted;
    }

    const nextPayment: AdminPaymentSettings = {
      upiId: cleanUpi,
      upiNumber: normalizedUpiNumber,
      bankAccountName: (paymentDraft.bankAccountName || '').trim(),
      bankName: (paymentDraft.bankName || '').trim(),
      bankAccountNo: (paymentDraft.bankAccountNo || '').trim(),
      bankIfscBranch: (paymentDraft.bankIfscBranch || '').trim(),
      qrDataUrl: (paymentDraft.qrDataUrl || '').trim(),
      updatedAt: new Date().toISOString(),
    };

    setSavingPayment(true);
    try {
      if (onSavePaymentSettings) {
        await onSavePaymentSettings(nextPayment);
      } else {
        await onSaveSettings({
          ...draft,
          upiId: nextPayment.upiId,
          upiNumber: nextPayment.upiNumber,
          bankAccountName: nextPayment.bankAccountName,
          bankName: nextPayment.bankName,
          bankAccountNo: nextPayment.bankAccountNo,
          bankIfscBranch: nextPayment.bankIfscBranch,
          paymentQrDataUrl: nextPayment.qrDataUrl,
        });
      }
      setPaymentDraft(nextPayment);
      setDraft((prev) => ({
        ...prev,
        upiId: nextPayment.upiId,
        upiNumber: nextPayment.upiNumber,
        bankAccountName: nextPayment.bankAccountName,
        bankName: nextPayment.bankName,
        bankAccountNo: nextPayment.bankAccountNo,
        bankIfscBranch: nextPayment.bankIfscBranch,
        paymentQrDataUrl: nextPayment.qrDataUrl,
      }));
      showTempNotice(
        'Payment System saved and synced live to Customer Checkout & Seller Hub!'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save Payment System.'
      );
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      setError('Read-Only Access: Saving settings is disabled for your account.');
      return;
    }
    setError('');
    setNotice('');

    let normalizedMobile = draft.mobile.trim();
    if (normalizedMobile) {
      const mobileCheck = normalizeIndianPhone(normalizedMobile);
      if (!mobileCheck.valid) {
        setError(`Mobile Number: ${mobileCheck.error}`);
        return;
      }
      normalizedMobile = mobileCheck.formatted;
    }

    let normalizedWhatsapp = draft.whatsapp.trim();
    if (normalizedWhatsapp) {
      const waCheck = normalizeIndianPhone(normalizedWhatsapp);
      if (!waCheck.valid) {
        setError(`WhatsApp Number: ${waCheck.error}`);
        return;
      }
      normalizedWhatsapp = waCheck.formatted;
    }

    const nextDraft: BusinessSettings = {
      ...draft,
      mobile: normalizedMobile,
      whatsapp: normalizedWhatsapp,
      upiId: (paymentDraft.upiId || draft.upiId || DEFAULT_ADMIN_UPI_ID).trim(),
      upiNumber: paymentDraft.upiNumber || draft.upiNumber || '',
      bankAccountName:
        paymentDraft.bankAccountName ?? draft.bankAccountName ?? '',
      bankName: paymentDraft.bankName ?? draft.bankName ?? '',
      bankAccountNo: paymentDraft.bankAccountNo ?? draft.bankAccountNo ?? '',
      bankIfscBranch: paymentDraft.bankIfscBranch ?? draft.bankIfscBranch ?? '',
      paymentQrDataUrl: paymentDraft.qrDataUrl ?? draft.paymentQrDataUrl ?? '',
    };

    setSaving(true);
    try {
      setDraft(nextDraft);
      await onSaveSettings(nextDraft);
      showTempNotice('Business settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      setError('Read-Only Access: Updating Google Sheets Webhook is disabled for your account.');
      return;
    }
    setError('');
    setNotice('');

    const cleanWebhook = webhookUrlInput.trim();
    if (cleanWebhook && !isValidSheetsWebhookUrl(cleanWebhook)) {
      setError(
        'Please enter a valid Google Sheets Webhook URL starting with https://'
      );
      return;
    }

    const nextSettings: BusinessSettings = {
      ...draft,
      googleSheetsWebhookUrl: cleanWebhook,
    };

    setSavingWebhook(true);
    try {
      await onSaveSettings(nextSettings);
      setDraft(nextSettings);
      setWebhookUrlInput(cleanWebhook);
      showTempNotice(
        cleanWebhook
          ? 'Google Sheets Webhook URL saved and background sync enabled.'
          : 'Google Sheets Webhook URL cleared.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to save Google Sheets Webhook URL.'
      );
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `glamour_galleria_backup_${todayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (readOnly) {
      e.target.value = '';
      setError('Read-Only Access: Restoring backups is disabled for your account.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as WorkspaceData;
        if (!parsed || !Array.isArray(parsed.clients) || !Array.isArray(parsed.invoices)) {
          setError('Invalid Glamour Galleria backup file.');
          return;
        }
        setError('');
        setPendingRestore(parsed);
      } catch {
        setError('Could not parse backup JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const inputClass =
    'w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3.5 py-2 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none';
  const labelClass = 'block text-xs font-semibold text-[#4A3B59] mb-1.5';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-24 md:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9EE] bg-white px-3.5 py-2 text-xs font-semibold text-[#4A3B59] hover:border-[#9333EA] hover:text-[#7E22CE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <div>
            <h1 className="font-display-serif text-2xl font-bold text-[#1F122B]">
              Settings &amp; Backup
            </h1>
            <p className="text-xs text-[#6B5B7B] mt-0.5">
              Customize branding, invoice defaults, UPI/bank details, currency, and backup/restore.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs font-medium text-[#15803D]">
          {notice}
        </div>
      )}
      {readOnly && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs font-semibold text-[#B45309] flex items-center gap-2">
          <Eye className="w-4 h-4 shrink-0" />
          <span>
            Read-Only Access: You can view settings, but editing, uploading, or restoring backups is disabled for your account.
          </span>
        </div>
      )}

      {/* Admin Panel Control (Master Admin Gmail Access & Granular Permissions) */}
      <section className="rounded-2xl border border-[#D8B4FE] bg-white p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F4ECF8] pb-3.5">
          <div>
            <h2 className="font-display-serif text-lg font-bold text-[#1F122B] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#7E22CE]" />
              <span>Admin Panel Control</span>
            </h2>
            <p className="text-xs text-[#6B5B7B] mt-0.5">
              Authorized Google Sign-In accounts, ON/OFF access toggles, and granular Admin permissions synced via Firestore.
            </p>
          </div>
          {isMasterAdmin ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] px-3 py-1.5 text-xs font-bold text-[#6D28D9] shrink-0 self-start sm:self-center">
              <Crown className="w-3.5 h-3.5 text-[#DB2777]" />
              <span>Master Admin Active</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3 py-1.5 text-xs font-semibold text-[#6B5B7B] shrink-0 self-start sm:self-center">
              <Lock className="w-3.5 h-3.5 text-[#7E22CE]" />
              <span>Master Admin Required to Edit</span>
            </span>
          )}
        </div>

        {/* Add Mail Form — Strictly Master Admin Only */}
        {isMasterAdmin ? (
          <form
            onSubmit={handleAddAdminMail}
            className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE] p-4 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1 min-w-0">
                <label htmlFor="admin-add-mail-input" className={labelClass}>
                  Add Mail (Authorize New Admin Gmail)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8E7C9E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-add-mail-input"
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="newadmin@gmail.com"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingAdminControl}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{savingAdminControl ? 'Saving...' : 'Add Mail'}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#4A3B59]">
                  Assign Permissions for New Gmail
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setNewAdminPerms({ ...DEFAULT_VIEW_ONLY_PERMISSIONS })
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                      newAdminPerms.viewOnly
                        ? 'border-[#DB2777] bg-[#FDF2F8] text-[#9D174D]'
                        : 'border-[#E6D9EE] bg-white text-[#4A3B59]'
                    }`}
                  >
                    Browse / View Only (ঘুরে দেখা)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewAdminPerms({ ...DEFAULT_FULL_ADMIN_PERMISSIONS })
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                      !newAdminPerms.viewOnly
                        ? 'border-[#7E22CE] bg-[#FAF5FF] text-[#6D28D9]'
                        : 'border-[#E6D9EE] bg-white text-[#4A3B59]'
                    }`}
                  >
                    Custom / Full Permissions
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-[#F3D5E8] bg-white px-3 py-2 text-xs font-semibold text-[#1F122B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAdminPerms.viewOnly}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setNewAdminPerms(
                      checked
                        ? { ...DEFAULT_VIEW_ONLY_PERMISSIONS }
                        : { ...DEFAULT_FULL_ADMIN_PERMISSIONS }
                    );
                  }}
                  className="rounded border-[#D8B4FE] text-[#DB2777] focus:ring-[#9333EA]"
                />
                <span>
                  Browse / View Only (ঘুরে দেখা) — Can open &amp; browse Admin Panel without edits, additions, or deletions
                </span>
              </label>

              {!newAdminPerms.viewOnly && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                  {ADMIN_PERMISSION_OPTIONS.map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2 rounded-xl border border-[#EFE2F5] bg-white px-3 py-2 text-xs font-medium text-[#4A3B59] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(newAdminPerms[opt.key])}
                        onChange={(e) =>
                          setNewAdminPerms((prev) => ({
                            ...prev,
                            [opt.key]: e.target.checked,
                          }))
                        }
                        className="rounded border-[#D8B4FE] text-[#7E22CE] focus:ring-[#9333EA]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </form>
        ) : (
          <div className="rounded-xl border border-[#EFE2F5] bg-[#FDFBFE] px-4 py-3 text-xs text-[#6B5B7B]">
            Only the Master Admin (<strong className="text-[#1F122B]">Rahulhaldar.in@gmail.com</strong>) can add new Gmails, toggle ON/OFF access, change permissions, or delete Gmails.
          </div>
        )}

        {/* Authorized Gmail Accounts List */}
        <div className="space-y-3">
          {adminPanelControl.accounts.map((account) => {
            const master = Boolean(
              account.isMaster || isMasterAdminEmail(account.email)
            );
            const isEditingPerms = editingPermEmail === account.email;
            const activePermBadges = account.permissions.viewOnly
              ? ['Browse / View Only (ঘুরে দেখা)']
              : ADMIN_PERMISSION_OPTIONS.filter((opt) =>
                  Boolean(account.permissions[opt.key])
                ).map((opt) => opt.label);

            return (
              <div
                key={account.email}
                className={`rounded-2xl border p-4 space-y-3 ${
                  master
                    ? 'border-[#D8B4FE] bg-gradient-to-r from-[#FAF5FF] to-[#FFF5FA]'
                    : 'border-[#EFE2F5] bg-white'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#1F122B] break-all">
                        {account.email}
                      </span>
                      {master ? (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#D8B4FE] bg-white px-2 py-0.5 text-[11px] font-bold text-[#6D28D9]">
                            <Crown className="w-3 h-3 text-[#DB2777]" />
                            <span>Master Admin</span>
                          </span>
                          <span className="inline-flex items-center rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
                            Always ON · Full Control
                          </span>
                        </>
                      ) : (
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                            account.enabled
                              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                              : 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                          }`}
                        >
                          {account.enabled ? 'ON · Enabled' : 'OFF · Disabled'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {master ? (
                        <span className="rounded-md bg-[#FAF5FF] border border-[#E9D5FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                          All Features &amp; Admin Panel Control (Cannot be disabled or deleted)
                        </span>
                      ) : activePermBadges.length > 0 ? (
                        activePermBadges.map((label) => (
                          <span
                            key={label}
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              account.permissions.viewOnly
                                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                                : 'border-[#EFE2F5] bg-[#FDF9FE] text-[#4A3B59]'
                            }`}
                          >
                            {label}
                          </span>
                        ))
                      ) : (
                        <span className="rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-2 py-0.5 text-[10px] font-semibold text-[#BE123C]">
                          No Action Permissions (Browse Only)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Non-master controls — Strictly Master Admin Only */}
                  {!master && isMasterAdmin && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={account.enabled}
                        aria-label={`Toggle access for ${account.email}`}
                        disabled={savingAdminControl}
                        onClick={() => void handleToggleAdminAccountStatus(account)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                          account.enabled
                            ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                            : 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                        }`}
                      >
                        <span
                          className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors ${
                            account.enabled ? 'bg-[#16A34A]' : 'bg-[#CBD5E1]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                              account.enabled ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                        <span>{account.enabled ? 'ON' : 'OFF'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingAdminControl}
                        onClick={() => {
                          if (isEditingPerms) {
                            setEditingPermEmail(null);
                          } else {
                            setEditingPermEmail(account.email);
                            setEditingPermsDraft({
                              ...normalizeAdminPermissions(account.permissions, false),
                            });
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E6D9EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer disabled:opacity-60"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isEditingPerms ? 'Close' : 'Permissions'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingAdminControl}
                        onClick={() => setDeleteAdminTarget(account)}
                        title={`Delete ${account.email}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Permissions Editor for Non-Master Account (Master Admin Only) */}
                {!master && isMasterAdmin && isEditingPerms && (
                  <div className="rounded-xl border border-[#E9D5FF] bg-[#FDF9FE] p-3.5 space-y-3">
                    <label className="flex items-center gap-2.5 rounded-xl border border-[#F3D5E8] bg-white px-3 py-2 text-xs font-semibold text-[#1F122B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingPermsDraft.viewOnly}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditingPermsDraft(
                            checked
                              ? { ...DEFAULT_VIEW_ONLY_PERMISSIONS }
                              : { ...DEFAULT_FULL_ADMIN_PERMISSIONS }
                          );
                        }}
                        className="rounded border-[#D8B4FE] text-[#DB2777] focus:ring-[#9333EA]"
                      />
                      <span>
                        Browse / View Only (ঘুরে দেখা) — Only view &amp; browse, no edits/additions/deletions
                      </span>
                    </label>

                    {!editingPermsDraft.viewOnly && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {ADMIN_PERMISSION_OPTIONS.map((opt) => (
                          <label
                            key={opt.key}
                            className="flex items-center gap-2 rounded-xl border border-[#EFE2F5] bg-white px-3 py-2 text-xs font-medium text-[#4A3B59] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(editingPermsDraft[opt.key])}
                              onChange={(e) =>
                                setEditingPermsDraft((prev) => ({
                                  ...prev,
                                  [opt.key]: e.target.checked,
                                }))
                              }
                              className="rounded border-[#D8B4FE] text-[#7E22CE] focus:ring-[#9333EA]"
                            />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPermEmail(null)}
                        className="rounded-xl border border-[#E6D9EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#4A3B59] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingAdminControl}
                        onClick={() => void handleSaveEditedPermissions(account)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Permissions</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Dynamic Payment System Card (Customer Checkout & Seller Hub Highlights) */}
      <form
        onSubmit={handleSavePaymentSystem}
        className="rounded-2xl border border-[#D8B4FE] bg-white p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F4ECF8] pb-3.5">
          <div>
            <h2 className="font-display-serif text-lg font-bold text-[#1F122B] flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#DB2777]" />
              <span>Payment System (Live UPI, Bank &amp; QR Code)</span>
            </h2>
            <p className="text-xs text-[#6B5B7B] mt-0.5">
              Changes saved here sync live to Seller Hub (highlight fees &amp; offer seats), Customer Checkout (when a product/seller has no custom payment details), and invoices.
            </p>
          </div>
          <button
            type="submit"
            disabled={readOnly || savingPayment || uploadingAsset === 'qr'}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-4 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingPayment ? 'Saving...' : 'Save Payment System'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5 items-start">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass}>
                UPI ID <span className="text-[#DB2777]">*</span>
              </label>
              <input
                type="text"
                required
                value={paymentDraft.upiId}
                onChange={(e) =>
                  setPaymentDraft((prev) => ({ ...prev, upiId: e.target.value }))
                }
                placeholder={DEFAULT_ADMIN_UPI_ID}
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div>
              <label className={labelClass}>UPI Number (PhonePe / GPay)</label>
              <input
                type="tel"
                value={paymentDraft.upiNumber || ''}
                onChange={(e) =>
                  setPaymentDraft((prev) => ({
                    ...prev,
                    upiNumber: e.target.value,
                  }))
                }
                placeholder="9876543210"
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div>
              <label className={labelClass}>Bank Account Holder Name</label>
              <input
                type="text"
                value={paymentDraft.bankAccountName || ''}
                onChange={(e) =>
                  setPaymentDraft((prev) => ({
                    ...prev,
                    bankAccountName: e.target.value,
                  }))
                }
                placeholder="Glamour Galleria / Holder Name"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Bank Name</label>
              <input
                type="text"
                value={paymentDraft.bankName || ''}
                onChange={(e) =>
                  setPaymentDraft((prev) => ({
                    ...prev,
                    bankName: e.target.value,
                  }))
                }
                placeholder="e.g. HDFC Bank / SBI"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Bank Account Number</label>
              <input
                type="text"
                value={paymentDraft.bankAccountNo || ''}
                onChange={(e) =>
                  setPaymentDraft((prev) => ({
                    ...prev,
                    bankAccountNo: e.target.value,
                  }))
                }
                placeholder="123456789012"
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div>
              <label className={labelClass}>IFSC Code / Branch</label>
              <input
                type="text"
                value={paymentDraft.bankIfscBranch || ''}
                onChange={(e) =>
                  setPaymentDraft((prev) => ({
                    ...prev,
                    bankIfscBranch: e.target.value,
                  }))
                }
                placeholder="HDFC0001234, Kolkata Branch"
                className={inputClass}
              />
            </div>
          </div>

          {/* Admin Payment QR Code Upload */}
          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F122B]">
                <QrCode className="w-4 h-4 text-[#7E22CE]" />
                <span>Payment QR Code Image</span>
              </div>
              <span className="text-[10px] font-semibold text-[#6B5B7B]">
                Saved to Cloudinary
              </span>
            </div>

            {paymentDraft.qrDataUrl ? (
              <div className="flex items-center gap-3">
                <div className="w-24 h-24 rounded-xl border border-[#D8B4FE] bg-white p-1.5 overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={getOptimizedMediaUrl(paymentDraft.qrDataUrl, 'image')}
                    alt="Admin Payment QR Code"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8B4FE] bg-white px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingAsset === 'qr'
                        ? `Uploading${uploadProgress !== null ? ` ${uploadProgress}%` : ''}...`
                        : 'Change QR'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={readOnly || uploadingAsset !== null}
                      onChange={handlePaymentQrUpload}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() =>
                      setPaymentDraft((prev) => ({ ...prev, qrDataUrl: '' }))
                    }
                    className="flex items-center gap-1 text-xs font-semibold text-[#BE123C] hover:underline cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove QR</span>
                  </button>
                </div>
              </div>
            ) : (
              <label className="rounded-xl border border-dashed border-[#D8B4FE] bg-white py-5 px-3 text-center flex flex-col items-center gap-1.5 hover:border-[#9333EA] transition-colors cursor-pointer">
                <QrCode className="w-6 h-6 text-[#9333EA]" />
                <span className="text-xs font-semibold text-[#6D28D9]">
                  {uploadingAsset === 'qr'
                    ? `Uploading QR${uploadProgress !== null ? ` ${uploadProgress}%` : ''}...`
                    : 'Upload Payment QR Code'}
                </span>
                <span className="text-[10px] text-[#6B5B7B]">
                  JPG / PNG / WEBP · Saved to Cloudinary
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={readOnly || uploadingAsset !== null}
                  onChange={handlePaymentQrUpload}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#F4ECF8] text-[11px] text-[#6B5B7B]">
          <span>
            Default UPI: <strong className="font-mono-num">{DEFAULT_ADMIN_UPI_ID}</strong>
          </span>
          <button
            type="button"
            disabled={readOnly}
            onClick={() =>
              setPaymentDraft({ ...DEFAULT_ADMIN_PAYMENT_SETTINGS })
            }
            className="font-semibold text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            Reset Payment Defaults
          </button>
        </div>
      </form>

      {/* Business & Invoice Customization Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#EFE2F5] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pb-5 border-b border-[#F4ECF8]">
          {/* Business Logo Upload */}
          <div className="rounded-2xl border border-[#F2E6F7] bg-[#FDF9FE] p-4 flex items-center gap-4">
            <BrandLogo
              logoDataUrl={draft.logoDataUrl}
              businessName={draft.businessName}
              size={72}
            />
            <div className="space-y-2 min-w-0 flex-1">
              <div>
                <div className="text-sm font-bold text-[#1F122B]">Business Logo</div>
                <div className="text-[11px] text-[#6B5B7B]">
                  {draft.logoDataUrl
                    ? 'Custom logo active across headers & invoices'
                    : 'Using default Glamour Galleria crest'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploadingAsset === 'logo'
                      ? `Uploading${uploadProgress !== null ? ` ${uploadProgress}%` : ''}...`
                      : 'Upload Logo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={readOnly || uploadingAsset !== null}
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  disabled={readOnly || !draft.logoDataUrl || uploadingAsset !== null}
                  onClick={handleResetLogo}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#FECDD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Default</span>
                </button>
              </div>
            </div>
          </div>

          {/* App Background Photo Upload */}
          <div className="rounded-2xl border border-[#F2E6F7] bg-[#FDF9FE] p-4 flex items-center gap-4">
            <div className="w-[72px] h-[72px] rounded-xl overflow-hidden border border-[#E6D9EE] bg-white shrink-0 relative">
              <img
                src={
                  draft.backgroundImageDataUrl && draft.backgroundImageDataUrl.trim()
                    ? getOptimizedMediaUrl(draft.backgroundImageDataUrl, 'image')
                    : DEFAULT_BACKGROUND_IMAGE_PATH
                }
                alt="App background preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
              {!draft.backgroundImageDataUrl && (
                <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 py-0.5 text-[9px] font-semibold text-white">
                  Default
                </span>
              )}
            </div>
            <div className="space-y-2 min-w-0 flex-1">
              <div>
                <div className="text-sm font-bold text-[#1F122B]">Background Photo</div>
                <div className="text-[11px] text-[#6B5B7B]">
                  {draft.backgroundImageDataUrl
                    ? 'Custom background synced across devices'
                    : 'Using default background photo'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer whitespace-nowrap">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>
                    {uploadingAsset === 'background'
                      ? `Uploading${uploadProgress !== null ? ` ${uploadProgress}%` : ''}...`
                      : 'Upload Background'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={readOnly || uploadingAsset !== null}
                    onChange={handleBackgroundUpload}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  disabled={readOnly || !draft.backgroundImageDataUrl || uploadingAsset !== null}
                  onClick={handleResetBackground}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#FECDD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Default</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Business Name</label>
            <input
              type="text"
              required
              value={draft.businessName}
              onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Tagline</label>
            <input
              type="text"
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Mobile Number</label>
            <input
              type="tel"
              value={draft.mobile}
              onChange={(e) => setDraft({ ...draft, mobile: e.target.value })}
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className={labelClass}>WhatsApp Number</label>
            <input
              type="tel"
              value={draft.whatsapp}
              onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })}
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Business Address</label>
            <input
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              placeholder="Shop / Studio Address, City, State, PIN"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>GSTIN (optional)</label>
            <input
              type="text"
              value={draft.gstin}
              onChange={(e) => setDraft({ ...draft, gstin: e.target.value.toUpperCase() })}
              placeholder="22AAAAA0000A1Z5"
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className={labelClass}>Invoice Number Prefix</label>
            <input
              type="text"
              value={draft.invoicePrefix}
              onChange={(e) => setDraft({ ...draft, invoicePrefix: e.target.value })}
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className={labelClass}>Currency</label>
            <select
              value={draft.currencyCode}
              onChange={(e) => {
                const code = e.target.value;
                const sym =
                  code === 'USD' ? '$' : code === 'EUR' ? '€' : code === 'GBP' ? '£' : '₹';
                setDraft({ ...draft, currencyCode: code, currencySymbol: sym });
              }}
              className={inputClass}
            >
              <option value="INR">Indian Rupee (₹ INR)</option>
              <option value="USD">US Dollar ($ USD)</option>
              <option value="GBP">British Pound (£ GBP)</option>
              <option value="EUR">Euro (€ EUR)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Invoice Footer Note</label>
            <textarea
              rows={2}
              value={draft.invoiceFooterNote}
              onChange={(e) => setDraft({ ...draft, invoiceFooterNote: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Social Tag Line (bottom of invoice)</label>
            <input
              type="text"
              value={draft.socialTagLine || ''}
              onChange={(e) => setDraft({ ...draft, socialTagLine: e.target.value })}
              placeholder="Loved your order? Tag us @glamour.galleria.in and share your look with us!"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#F4ECF8]">
          <button
            type="button"
            disabled={readOnly}
            onClick={() =>
              setDraft((prev) => ({
                ...DEFAULT_SETTINGS,
                viewPanel: prev.viewPanel,
                highlightConfig: prev.highlightConfig,
                bangladeshConfig: prev.bangladeshConfig,
                sellerHubEnabled: prev.sellerHubEnabled,
                adminPanelControl: prev.adminPanelControl,
                googleSheetsWebhookUrl: prev.googleSheetsWebhookUrl,
              }))
            }
            className="text-xs font-semibold text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer disabled:opacity-50"
          >
            Reset Defaults
          </button>
          <button
            type="submit"
            disabled={readOnly || saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      {/* Google Sheets Webhook URL Auto-Sync */}
      <form
        onSubmit={handleSaveWebhook}
        className="rounded-2xl border border-[#EFE2F5] bg-white p-5 sm:p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-bold text-[#1F122B] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#15803D]" />
            <span>Google Sheets Background Sync</span>
          </h2>
          <p className="text-xs text-[#6B5B7B] mt-0.5">
            Automatically sends client details (email, mobile, WhatsApp, address, city &amp; state, PIN, orders, billed &amp; due totals — never passwords) and order entries in the background whenever saved or updated.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="google-sheets-webhook-url" className={labelClass}>
              Google Sheets Webhook URL
            </label>
            <input
              id="google-sheets-webhook-url"
              type="url"
              value={webhookUrlInput}
              onChange={(e) => setWebhookUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={readOnly || savingWebhook}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingWebhook ? 'Saving...' : 'Save Webhook'}</span>
          </button>
        </div>
      </form>

      {/* Backup & Restore */}
      <div className="rounded-2xl border border-[#EFE2F5] bg-white p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1F122B]">Backup &amp; Restore</h2>
          <p className="text-xs text-[#6B5B7B] mt-0.5">
            Download a complete JSON backup of all clients, products, invoices, payments, expenses, and settings, or restore from a previous backup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 rounded-xl border border-[#7E22CE] bg-white px-4 py-2.5 text-xs font-semibold text-[#7E22CE] hover:bg-[#F5F3FF] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Full Backup (.json)</span>
          </button>

          <label
            className={`inline-flex items-center gap-2 rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-4 py-2.5 text-xs font-semibold text-[#1F122B] ${
              readOnly
                ? 'opacity-50 cursor-not-allowed'
                : 'hover:border-[#DB2777] cursor-pointer'
            }`}
          >
            <Upload className="w-4 h-4 text-[#DB2777]" />
            <span>Restore from Backup (.json)</span>
            <input
              type="file"
              accept="application/json,.json"
              disabled={readOnly}
              onChange={handleSelectRestoreFile}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {onSignOut && (
        <div className="rounded-2xl border border-[#FECDD3] bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#1F122B]">Admin Session</h2>
            <p className="text-xs text-[#6B5B7B] mt-0.5">
              {adminEmail
                ? `Signed in as ${adminEmail}. Logout to lock the Admin Panel on this device.`
                : 'Logout to lock the Admin Panel and end your current admin session.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteAdminTarget)}
        title="Delete Authorized Gmail"
        message={`Remove ${deleteAdminTarget?.email || ''} from GG Admin Panel? They will immediately lose Admin sign-in access.`}
        confirmLabel="Delete Gmail"
        destructive
        onConfirm={handleConfirmDeleteAdminAccount}
        onCancel={() => setDeleteAdminTarget(null)}
      />

      <ConfirmModal
        open={Boolean(pendingRestore)}
        title="Restore Backup Data"
        message="Restoring a backup will replace your current clients, products, invoices, payments, expenses, and settings with the contents of the backup file. Continue?"
        confirmLabel="Restore Backup"
        destructive={false}
        onConfirm={async () => {
          if (!pendingRestore) return;
          await onRestoreBackup(pendingRestore);
          setPendingRestore(null);
          setNotice('Backup restored successfully.');
        }}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
};
