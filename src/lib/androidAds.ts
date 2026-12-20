import { Capacitor } from '@capacitor/core';

const TEST_IDS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  appOpen: 'ca-app-pub-3940256099942544/9257395921',
};

export function androidAdIds(
  platform: string,
  mode: string | undefined,
  live: { banner?: string; interstitial?: string; appOpen?: string },
) {
  if (platform !== 'android') return null;
  if (mode === 'test') return TEST_IDS;
  const valid = (value: string | undefined): value is string => /^ca-app-pub-\d+\/\d+$/.test(value || '');
  if (mode !== 'live' || !valid(live.banner) || !valid(live.interstitial) || !valid(live.appOpen)) return null;
  return { banner: live.banner, interstitial: live.interstitial, appOpen: live.appOpen };
}

export const adIds = androidAdIds(Capacitor.getPlatform(), import.meta.env?.VITE_ADMOB_MODE, {
  banner: import.meta.env?.VITE_ADMOB_BANNER_ID,
  interstitial: import.meta.env?.VITE_ADMOB_INTERSTITIAL_ID,
  appOpen: import.meta.env?.VITE_ADMOB_APP_OPEN_ID,
});

export function validLiveAppId(appId: string, ids: { banner: string; interstitial: string; appOpen: string }): boolean {
  const match = /^(ca-app-pub-\d+)~\d+$/.exec(appId);
  return Boolean(match && match[1] !== 'ca-app-pub-3940256099942544' &&
    [ids.banner, ids.interstitial, ids.appOpen].every((id) => id.startsWith(`${match[1]}/`)));
}

export function interstitialDue(actions: number, ready: boolean, lastShown: number, now: number): boolean {
  return ready && actions >= 3 && (lastShown === 0 || now - lastShown >= 180_000);
}
