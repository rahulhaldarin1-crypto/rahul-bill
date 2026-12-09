import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  hasNativeInAppApkUpdater,
  NativeApkUpdateInfo,
  NativeApkUpdateStatus,
  openNativeExternalUrl,
  registerNativeBackHandler,
  retryNativePendingApkInstall,
  startNativeApkUpdate,
  subscribeNativeApkUpdateStatus,
} from '../utils/nativeAndroidBridge';

interface ApkUpdateModalProps {
  updateInfo: NativeApkUpdateInfo;
  onDismiss: () => void;
}

function formatMbProgress(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const ApkUpdateModal: React.FC<ApkUpdateModalProps> = ({
  updateInfo,
  onDismiss,
}) => {
  const [updateStatus, setUpdateStatus] = useState<NativeApkUpdateStatus>({
    state: 'idle',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    message: '',
  });
  const canUseInAppUpdater = hasNativeInAppApkUpdater();

  useEffect(() => {
    const unregisterStatus = subscribeNativeApkUpdateStatus((nextStatus) => {
      setUpdateStatus(nextStatus);
    });
    return unregisterStatus;
  }, []);

  useEffect(() => {
    const unregister = registerNativeBackHandler(() => {
      if (!updateInfo.forceUpdate && updateStatus.state !== 'downloading') {
        onDismiss();
      }
      return true;
    });
    return unregister;
  }, [onDismiss, updateInfo.forceUpdate, updateStatus.state]);

  const handleStartUpdate = () => {
    if (canUseInAppUpdater) {
      setUpdateStatus({
        state: 'downloading',
        progress: 1,
        downloadedBytes: 0,
        totalBytes: 0,
        message: 'Starting in-app download...',
      });
      const started = startNativeApkUpdate(
        updateInfo.apkUrl,
        updateInfo.latestVersionName
      );
      if (started) return;
      setUpdateStatus({
        state: 'error',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: 'Could not start in-app update download. Please try again.',
      });
      return;
    }

    openNativeExternalUrl(updateInfo.apkUrl);
  };

  const handleContinueInstall = () => {
    const launched = retryNativePendingApkInstall();
    if (!launched) {
      handleStartUpdate();
    }
  };

  const isDownloading = updateStatus.state === 'downloading';
  const isPermissionRequired = updateStatus.state === 'permission_required';
  const isInstalling = updateStatus.state === 'installing';
  const isError = updateStatus.state === 'error';
  const downloadedMb = formatMbProgress(updateStatus.downloadedBytes);
  const totalMb = formatMbProgress(updateStatus.totalBytes);

  return (
    <div
      className="no-print fixed inset-0 z-[10035] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Update Available"
      onClick={() => {
        if (!updateInfo.forceUpdate && !isDownloading) {
          onDismiss();
        }
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border border-[#CBD5E1] bg-white p-6 shadow-2xl space-y-4 text-[#0F172A]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#0F4C5C] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#0F172A] leading-tight">
                Update Available
              </h2>
              <p className="text-xs font-medium text-[#475569] mt-0.5">
                A newer GG MESSAGE APK is ready
              </p>
            </div>
          </div>

          {!updateInfo.forceUpdate && !isDownloading && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close update prompt"
              className="p-1.5 rounded-full text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#64748B]">
            Installed: v{updateInfo.installedVersionName}
          </span>
          <span className="rounded-lg bg-[#CCFBF1] px-2 py-0.5 font-bold text-[#0F4C5C]">
            New: v{updateInfo.latestVersionName}
          </span>
        </div>

        {updateInfo.releaseNotes && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#334155] leading-relaxed">
            {updateInfo.releaseNotes}
          </div>
        )}

        {isDownloading && (
          <div className="rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F4C5C]">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span className="truncate">
                  {updateStatus.message || 'Downloading APK...'}
                </span>
              </span>
              <span className="font-mono-num shrink-0">
                {updateStatus.progress}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#CCFBF1] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0F4C5C] transition-all duration-300"
                style={{ width: `${Math.max(4, updateStatus.progress)}%` }}
              />
            </div>
            {downloadedMb && (
              <div className="text-[11px] font-mono-num text-[#475569] text-right">
                {totalMb ? `${downloadedMb} / ${totalMb}` : downloadedMb}
              </div>
            )}
          </div>
        )}

        {isPermissionRequired && (
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {updateStatus.message ||
                'Allow "Install unknown apps" permission for GG MESSAGE to install the downloaded update.'}
            </span>
          </div>
        )}

        {isInstalling && (
          <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#065F46] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {updateStatus.message ||
                'Android installer opened. Tap Install to finish updating.'}
            </span>
          </div>
        )}

        {isError && (
          <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-medium text-[#BE123C] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{updateStatus.message || 'Could not download update.'}</span>
          </div>
        )}

        <div className="flex items-center gap-2.5 pt-1">
          {!updateInfo.forceUpdate && !isDownloading && (
            <button
              type="button"
              onClick={onDismiss}
              className="flex-1 rounded-2xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              Later
            </button>
          )}

          {isPermissionRequired || isInstalling ? (
            <button
              type="button"
              onClick={handleContinueInstall}
              className="flex-[1.3] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#0D3F4D] transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{isInstalling ? 'Open Installer Again' : 'Install Update'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isDownloading}
              onClick={handleStartUpdate}
              className="flex-[1.3] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#0D3F4D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Downloading {updateStatus.progress}%</span>
                </>
              ) : (
                <>
                  <ArrowDownToLine className="w-4 h-4 shrink-0" />
                  <span>{isError ? 'Retry Update' : 'Update Now'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
