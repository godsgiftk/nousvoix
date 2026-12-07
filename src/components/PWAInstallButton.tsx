import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (isInstalled) {
    return null;
  }

  function copyText(key: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#14532D] text-[#14532D] rounded-md hover:bg-[#ECFDF5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://ais-pre-w6oxf6furfrp5v57irwiq6-715893115639.europe-west3.run.app';
  const bubblewrapCmd = `npx @bubblewrap/cli init --manifest=${originUrl}/manifest.webmanifest && npx @bubblewrap/cli build`;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#D6CEBE] text-[#3E3934] rounded-md hover:border-[#14532D] hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span>{isIOS ? 'Install on iOS' : 'Android App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/50 p-4">
          <div className="w-full max-w-lg bg-[#FBF9F5] border border-[#E2DACB] rounded-lg p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2DACB]">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1C1917]">
                  {isIOS ? 'Install NousVoix on iPhone / iPad' : 'Install NousVoix on Android & Build APK'}
                </h3>
                <p className="text-xs text-[#575049] mt-1">
                  Offline-ready literary reader &amp; audio companion (com.nousvoix.ourstories)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-[#575049] hover:text-[#1C1917] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="py-4 space-y-3 text-sm text-[#3E3934]">
                <p>1. Open this app directly in Safari on your iPhone or iPad.</p>
                <p>
                  2. Tap the <strong>Share</strong> icon in the Safari toolbar.
                </p>
                <p>
                  3. Scroll down and select <strong>Add to Home Screen</strong>.
                </p>
              </div>
            ) : (
              <div className="py-4 space-y-4 text-xs text-[#3E3934]">
                <div className="p-3.5 bg-[#F3EFE6] border border-[#E2DACB] rounded-md space-y-2">
                  <div className="font-semibold text-[#1C1917]">
                    Option 1 — Instant Android Install (Chrome WebAPK)
                  </div>
                  <p className="text-[#575049] leading-relaxed">
                    {isAndroid
                      ? 'Open Chrome menu (⋮) in the top corner and tap "Add to Home screen" -> "Install" to install NousVoix as a standalone Android app.'
                      : 'Open your Shared App URL in Google Chrome on any Android phone and tap "Install App" in the Chrome menu to install immediately with offline support.'}
                  </p>
                </div>

                <div className="p-3.5 bg-[#FFFFFF] border border-[#E2DACB] rounded-md space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1C1917]">
                      Option 2 — Compile Signed Android APK (TWA / Bubblewrap)
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('bw', bubblewrapCmd)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14532D] hover:underline cursor-pointer"
                    >
                      {copiedKey === 'bw' ? (
                        <>
                          <Check className="w-3 h-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy CLI
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[#575049]">
                    Run on a computer with Node.js + Java/Android SDK (this repo includes{' '}
                    <code className="font-mono text-[#1C1917]">twa-manifest.json</code> and{' '}
                    <code className="font-mono text-[#1C1917]">capacitor.config.json</code>):
                  </p>
                  <pre className="p-2.5 bg-[#F3EFE6] border border-[#E2DACB] rounded text-[11px] font-mono text-[#1C1917] overflow-x-auto">
                    {bubblewrapCmd}
                  </pre>
                  <p className="text-[#575049]">
                    Outputs <code className="font-mono text-[#1C1917]">app-release-signed.apk</code> ready to sideload on Android or publish to Google Play.
                  </p>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#E2DACB] flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium bg-[#14532D] text-white rounded-md hover:bg-[#0F3F22] cursor-pointer"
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
