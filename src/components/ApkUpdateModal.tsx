import React, { useEffect } from 'react';
import { ArrowDownToLine, Sparkles, X } from 'lucide-react';
import {
  NativeApkUpdateInfo,
  openNativeExternalUrl,
  registerNativeBackHandler,
} from '../utils/nativeAndroidBridge';

interface ApkUpdateModalProps {
  updateInfo: NativeApkUpdateInfo;
  onDismiss: () => void;
}

export const ApkUpdateModal: React.FC<ApkUpdateModalProps> = ({
  updateInfo,
  onDismiss,
}) => {
  useEffect(() => {
    const unregister = registerNativeBackHandler(() => {
      if (!updateInfo.forceUpdate) {
        onDismiss();
      }
      return true;
    });
    return unregister;
  }, [onDismiss, updateInfo.forceUpdate]);

  const handleDownloadClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const openedViaBridge = openNativeExternalUrl(updateInfo.apkUrl);
    if (openedViaBridge) {
      e.preventDefault();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[10035] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Update Available"
      onClick={() => {
        if (!updateInfo.forceUpdate) {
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

          {!updateInfo.forceUpdate && (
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

        <div className="flex items-center gap-2.5 pt-1">
          {!updateInfo.forceUpdate && (
            <button
              type="button"
              onClick={onDismiss}
              className="flex-1 rounded-2xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              Later
            </button>
          )}

          <a
            href={updateInfo.apkUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleDownloadClick}
            className="flex-[1.3] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#0D3F4D] transition-colors cursor-pointer"
          >
            <ArrowDownToLine className="w-4 h-4 shrink-0" />
            <span>Download Update</span>
          </a>
        </div>
      </div>
    </div>
  );
};
