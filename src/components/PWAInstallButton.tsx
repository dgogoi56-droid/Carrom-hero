import React, { useState } from 'react';
import { Download, Smartphone, X, Share, MoreVertical, Check } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { copyTextToClipboard } from '../utils/shareLinks';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyAppUrl = async () => {
    const ok = await copyTextToClipboard(window.location.origin);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-semibold text-[11px] sm:text-xs transition-colors whitespace-nowrap shrink-0"
        title="Install CARROMHERO on your Android phone or desktop"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xs:inline sm:inline">
          {isInstallable ? 'Install App' : isIOS ? 'Get App' : 'Install App'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#12151C] border border-white/15 p-5 shadow-2xl text-slate-100 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="CARROMHERO App Icon"
                  className="w-11 h-11 rounded-xl border border-white/15 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-bold text-white">Install CARROMHERO</h3>
                  <p className="text-[11px] text-slate-400">
                    {isIOS ? 'iPhone & iPad (Safari)' : 'Android & Desktop App'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Tap the <strong className="text-white inline-flex items-center gap-1"><Share className="w-3 h-3" /> Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>, then tap <strong className="text-white">Add</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Open this app directly in <strong className="text-white">Google Chrome</strong> on your Android phone{isAndroid ? '' : ' (or copy the link below)'}.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Tap the Chrome menu <strong className="text-white inline-flex items-center"><MoreVertical className="w-3 h-3" /></strong> in the top-right corner and select <strong className="text-white">Install app</strong> (or <strong className="text-white">Add to Home screen</strong>).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Launch <strong className="text-white">CARROMHERO</strong> full-screen from your Android home screen with offline fixture support.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyAppUrl}
                className="flex-1 py-2 px-3 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                    Copy App Link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="py-2 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
