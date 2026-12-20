export const WEB_AD_CLIENT = 'ca-pub-1781959429664740';

type GoogleCallback = () => void;
type ConsentCallback = { CONSENT_API_READY?: GoogleCallback; CONSENT_DATA_READY?: GoogleCallback };

declare global {
  interface Window {
    googlefc?: {
      callbackQueue?: { push(callback: GoogleCallback | ConsentCallback): number };
      showRevocationMessage?: GoogleCallback;
    };
    adsbygoogle?: { push(ad: Record<string, never>): number };
  }
}

export type AdSenseMode = 'off' | 'privacy-test' | 'live';

export function adSenseMode(
  mode: string | undefined,
  allowedHost: string | undefined,
  location: Pick<Location, 'hostname' | 'protocol'>,
  slot: string | undefined
): AdSenseMode {
  if (location.protocol !== 'https:' || !allowedHost || location.hostname !== allowedHost) return 'off';
  if (mode === 'privacy-test') return mode;
  return mode === 'live' && /^\d+$/.test(slot || '') ? mode : 'off';
}

export function startAdSense(
  slot: HTMLElement,
  requestAds: boolean,
  onPrivacyReady: () => void,
  onError: (error: unknown) => void
): () => void {
  let active = true;
  let scriptLoaded = false;
  let consentReady = false;
  let requested = false;
  const googlefc = window.googlefc || {};
  window.googlefc = googlefc;
  googlefc.callbackQueue = googlefc.callbackQueue || [];

  const requestAd = () => {
    if (!requestAds || !active || !scriptLoaded || !consentReady || requested || slot.dataset.coopAdRequested === 'true') return;
    requested = true;
    slot.dataset.coopAdRequested = 'true';
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch (error) {
      onError(error);
    }
  };
  googlefc.callbackQueue.push({ CONSENT_API_READY: () => { if (active) onPrivacyReady(); } });
  googlefc.callbackQueue.push({ CONSENT_DATA_READY: () => { consentReady = true; requestAd(); } });

  let script = document.querySelector<HTMLScriptElement>('script[data-coop-adsense]');
  const isNewScript = !script;
  if (!script) {
    script = document.createElement('script');
    script.dataset.coopAdsense = 'true';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${WEB_AD_CLIENT}`;
  }
  const currentScript = script;
  const onLoad = () => {
    scriptLoaded = true;
    currentScript.dataset.coopLoaded = 'true';
    requestAd();
  };
  const onLoadError = () => {
    currentScript.dataset.coopFailed = 'true';
    if (active) onError(new Error('The AdSense script could not be loaded.'));
  };
  currentScript.addEventListener('load', onLoad);
  currentScript.addEventListener('error', onLoadError);
  if (currentScript.dataset.coopLoaded === 'true') onLoad();
  if (currentScript.dataset.coopFailed === 'true') onLoadError();
  if (isNewScript) document.head.appendChild(currentScript);

  return () => {
    active = false;
    currentScript.removeEventListener('load', onLoad);
    currentScript.removeEventListener('error', onLoadError);
  };
}

export function showAdPrivacyChoices(): void {
  const googlefc = window.googlefc;
  if (!googlefc?.showRevocationMessage || !googlefc.callbackQueue) {
    throw new Error('Advertising privacy settings are not available.');
  }
  googlefc.callbackQueue.push(googlefc.showRevocationMessage);
}
