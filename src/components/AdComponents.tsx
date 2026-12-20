import { useEffect, useRef, useState } from 'react';
import type { PlanTier } from '../types';
import { adSenseMode, showAdPrivacyChoices, startAdSense, WEB_AD_CLIENT } from '../lib/webAdSense';

export function TopBannerAd({ plan }: { plan: PlanTier }) {
  const slot = useRef<HTMLDivElement>(null);
  const [privacyReady, setPrivacyReady] = useState(false);
  const [error, setError] = useState('');
  const adSlot = import.meta.env.VITE_ADSENSE_SLOT as string | undefined;
  const mode = plan === 'free'
    ? adSenseMode(import.meta.env.VITE_ADSENSE_MODE, import.meta.env.VITE_ADSENSE_HOST, window.location, adSlot)
    : 'off';

  useEffect(() => {
    if (mode === 'off' || !slot.current) return;
    return startAdSense(slot.current, mode === 'live', () => setPrivacyReady(true), (cause) => {
      console.error('AdSense or privacy setup failed:', cause);
      setError('Advertising or privacy settings are unavailable.');
    });
  }, [mode]);

  if (mode === 'off') return null;

  return (
    <div ref={slot} className="w-full bg-white px-4 py-2">
      <div className="mx-auto max-w-7xl">
        <div className="flex items-center justify-between text-xs text-[#475569]">
          <span>{mode === 'live' ? 'Advertisement' : 'Advertising privacy test'}</span>
          {privacyReady && (
            <button type="button" className="underline" onClick={() => {
              try {
                showAdPrivacyChoices();
              } catch (cause) {
                console.error('Unable to open advertising privacy settings:', cause);
                setError('Advertising privacy settings are unavailable.');
              }
            }}>
              Advertising privacy settings
            </button>
          )}
        </div>
        {mode === 'live' && (
          <ins className="adsbygoogle" style={{ display: 'block' }} data-ad-client={WEB_AD_CLIENT}
            data-ad-slot={adSlot} data-ad-format="auto" data-full-width-responsive="true" />
        )}
        {error && <p role="status" className="text-xs text-[#475569]">{error}</p>}
      </div>
    </div>
  );
}
