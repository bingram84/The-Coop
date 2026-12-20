import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 font-medium rounded-xl bg-[#006045] text-white hover:bg-[#007A55] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${
          compact ? 'px-3 py-2 text-xs min-h-[38px]' : 'w-full px-4 py-3 text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${
            compact ? 'px-3 py-2 text-xs min-h-[38px]' : 'w-full px-4 py-3 text-sm min-h-[44px]'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          Add to Home Screen
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[60] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl p-6 pb-safe space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold font-display text-[#0F172A]">Install Feathers and Fluff on iOS</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#475569] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-[#475569] space-y-2 list-decimal list-inside">
                <li>Tap the <strong className="text-[#0F172A]">Share</strong> button in Safari.</li>
                <li>Scroll down and tap <strong className="text-[#0F172A]">Add to Home Screen</strong>.</li>
                <li>Tap <strong className="text-[#0F172A]">Add</strong> to launch Feathers and Fluff full screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#006045] text-white text-sm font-medium cursor-pointer"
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
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="w-full bg-[#D97706] text-white px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2 shrink-0"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline — queued changes sync when the app is open and online.</span>
    </div>
  );
}
