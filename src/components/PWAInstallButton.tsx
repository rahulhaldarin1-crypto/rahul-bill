import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { isAdminOnlyAppMode, isStandaloneGgMessageHost } from '../utils/appMode';

interface PWAInstallButtonProps {
  variant?: 'menu-card' | 'header-chip';
  onActionComplete?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'menu-card',
  onActionComplete,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const adminMode = isAdminOnlyAppMode();
  const messageMode = isStandaloneGgMessageHost();
  const appTitle = adminMode
    ? 'GG Admin App'
    : messageMode
      ? 'GG MESSAGE'
      : 'Glamour Galleria App';
  const appShortTitle = adminMode
    ? 'GG Admin'
    : messageMode
      ? 'GG MESSAGE'
      : 'Glamour Galleria';
  const installSubtext = adminMode
    ? 'Add to home screen for fast full-screen Admin access'
    : messageMode
      ? 'Install GG MESSAGE for instant chats & calls'
      : 'Add to home screen for fast full-screen shopping';

  if (isInstalled) {
    return null;
  }

  if (variant === 'header-chip') {
    if (!isInstallable) return null;
    return (
      <button
        type="button"
        onClick={() => {
          void install().then((ok) => {
            if (ok) onActionComplete?.();
          });
        }}
        title={`Install ${appTitle}`}
        className={`${
          adminMode || messageMode ? 'inline-flex' : 'hidden sm:inline-flex'
        } items-center gap-1.5 rounded-full border ${
          messageMode
            ? 'border-[#0F4C5C]/25 bg-[#F0FDFA] text-[#0F4C5C] hover:border-[#0F4C5C] hover:bg-[#CCFBF1]/60'
            : 'border-[#D8B4FE] bg-[#FAF5FF] text-[#6D28D9] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
        } px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install().then((ok) => {
            if (ok) onActionComplete?.();
          });
        }}
        className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl border border-[#E9D5FF] bg-[#FAF5FF] px-3.5 py-3 text-left text-[#6D28D9] hover:border-[#9333EA] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#DB2777] to-[#7E22CE] text-white flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#1F122B]">
              Install {appTitle}
            </div>
            <div className="text-[11px] text-[#6B5B7B]">
              {installSubtext}
            </div>
          </div>
        </div>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl border border-[#E9D5FF] bg-[#FAF5FF] px-3.5 py-3 text-left text-[#6D28D9] hover:border-[#9333EA] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#DB2777] to-[#7E22CE] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#1F122B]">
                Install on iPhone / iPad
              </div>
              <div className="text-[11px] text-[#6B5B7B]">
                Tap for Safari Add to Home Screen instructions
              </div>
            </div>
          </div>
        </button>

        {showIOSGuide && (
          <div
            className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-[#EFE2F5] bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display-serif text-lg font-bold text-[#1F122B]">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-full text-[#6B5B7B] hover:bg-[#FAF5FF] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-[#4A3B59] list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> to install {appShortTitle}.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const isMessageHost = isStandaloneGgMessageHost();

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-20 left-4 right-4 sm:right-auto z-[55] flex items-center justify-between gap-3 rounded-xl bg-[#B45309] px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">
          {isMessageHost
            ? 'Offline — Reconnect to sync chats, calls & updates'
            : 'Offline Mode — Reconnect for live catalog & orders'}
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          const next = new URL(window.location.href);
          next.searchParams.set('t', String(Date.now()));
          window.location.replace(next.toString());
        }}
        className="shrink-0 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/30 cursor-pointer"
      >
        Retry
      </button>
    </div>
  );
};
