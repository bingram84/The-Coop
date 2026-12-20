import { useCallback, useEffect, useRef, useState } from 'react';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  AdMob, AdmobConsentStatus, AppOpenAdPluginEvents, BannerAdPluginEvents,
  BannerAdPosition, BannerAdSize, InterstitialAdPluginEvents,
} from '@capacitor-community/admob';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { User } from 'firebase/auth';
import type { NavSection, PlanTier } from '../types';
import { auth } from '../firebase';
import { adIds, interstitialDue, validLiveAppId } from './androidAds';

const BannerLayout = registerPlugin<{
  setHeight(options: { height: number }): Promise<void>;
  getAppId(): Promise<{ appId: string }>;
}>('BannerLayout');
const functions = getFunctions(undefined, 'us-east1');
const reserve = httpsCallable<void, { allowed: boolean }>(functions, 'reserveAd');

async function reservePromptly(): Promise<boolean> {
  const started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), 900);
  });
  try {
    const result = await Promise.race([reserve(), timeout]);
    if (result === false) {
      console.warn('Ad reservation timed out.');
      return false;
    }
    if (typeof result.data?.allowed !== 'boolean') throw new Error('Invalid ad reservation response.');
    return result.data.allowed && performance.now() - started < 900;
  } catch (error) {
    console.error('Unable to reserve a full-screen ad:', error);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function useAndroidAds(
  authReady: boolean,
  user: User | null,
  plan: PlanTier | undefined,
  section: NavSection,
  setSection: (section: NavSection) => void,
) {
  const [startupPending, setStartupPending] = useState(Boolean(adIds));
  const [privacyRequired, setPrivacyRequired] = useState(false);
  const [privacyPending, setPrivacyPending] = useState(false);
  const [consentRevision, setConsentRevision] = useState(0);
  const startup = useRef(Boolean(adIds));
  const startupTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const allowed = useRef(false);
  const currentSection = useRef(section);
  const ready = useRef(false);
  const loadedAt = useRef(0);
  const preparing = useRef(false);
  const nextLoadAttempt = useRef(0);
  const actions = useRef(0);
  const lastShown = useRef(0);
  const showing = useRef(false);
  const generation = useRef(0);
  const pending = useRef(false);
  const preload = useRef<() => void>(() => {});
  const bannerQueue = useRef<Promise<void>>(Promise.resolve());
  currentSection.current = section;

  const finishStartup = useCallback(() => {
    startup.current = false;
    if (startupTimer.current) clearTimeout(startupTimer.current);
    setStartupPending(false);
  }, []);

  useEffect(() => {
    if (!adIds) return;
    startupTimer.current = setTimeout(finishStartup, 6000);
    return () => { if (startupTimer.current) clearTimeout(startupTimer.current); };
  }, [finishStartup]);

  useEffect(() => {
    if (authReady && (!user || (plan && plan !== 'free'))) finishStartup();
  }, [authReady, user, plan, finishStartup]);

  const eligible = Boolean(adIds && authReady && (!user || plan === 'free'));
  useEffect(() => {
    if (!eligible || !adIds) {
      setPrivacyRequired(false);
      return;
    }
    const ids = adIds;
    const uid = user?.uid;
    let active = true;
    const listeners: PluginListenerHandle[] = [];
    const enqueueBanner = (operation: () => Promise<void>) => {
      bannerQueue.current = bannerQueue.current.then(operation).catch((error: unknown) => {
        console.error('Unable to update the Android ad banner:', error);
      });
    };
    const prepare = async () => {
      if (!active || !allowed.current || ready.current || preparing.current || performance.now() < nextLoadAttempt.current) return;
      preparing.current = true;
      try {
        await AdMob.prepareInterstitial({ adId: ids.interstitial });
        if (active && allowed.current) {
          ready.current = true;
          loadedAt.current = performance.now();
        }
      } catch (error) {
        nextLoadAttempt.current = performance.now() + 60_000;
        console.error('Unable to load an interstitial ad:', error);
      } finally {
        preparing.current = false;
      }
    };
    preload.current = () => { void prepare(); };
    const onInterstitialEnd = () => {
      showing.current = false;
      if (active) void prepare();
    };
    const setup = async () => {
      if (import.meta.env.VITE_ADMOB_MODE === 'live') {
        const { appId } = await BannerLayout.getAppId();
        if (!validLiveAppId(appId, ids)) throw new Error('The Android AdMob app ID does not match the live ad units.');
      }
      listeners.push(await AdMob.addListener(InterstitialAdPluginEvents.Dismissed, onInterstitialEnd));
      listeners.push(await AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, (error) => {
        console.error('Interstitial ad failed to show:', error);
        onInterstitialEnd();
      }));
      listeners.push(await AdMob.addListener(AppOpenAdPluginEvents.Closed, () => {
        showing.current = false;
        finishStartup();
      }));
      listeners.push(await AdMob.addListener(AppOpenAdPluginEvents.FailedToShow, (error) => {
        console.error('App-open ad failed to show:', error);
        showing.current = false;
        finishStartup();
      }));
      listeners.push(await AdMob.addListener(BannerAdPluginEvents.SizeChanged, ({ height }) => {
        if (active) enqueueBanner(async () => { if (active) await BannerLayout.setHeight({ height }); });
      }));
      listeners.push(await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (error) => {
        console.error('Banner ad failed to load:', error);
        if (active) enqueueBanner(async () => { if (active) await BannerLayout.setHeight({ height: 0 }); });
      }));
      if (!active) return;
      let consent = await AdMob.requestConsentInfo();
      if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
        consent = await AdMob.showConsentForm();
      }
      if (!active) return;
      setPrivacyRequired(consent.privacyOptionsRequirementStatus === 'REQUIRED');
      if (!consent.canRequestAds) {
        finishStartup();
        return;
      }
      await AdMob.initialize();
      if (!active) return;
      allowed.current = true;
      enqueueBanner(async () => {
        if (!active || !allowed.current) return;
        const options = { adId: ids.banner, adSize: BannerAdSize.ADAPTIVE_BANNER, position: BannerAdPosition.TOP_CENTER };
        await AdMob.prepareBanner(options);
        if (!active || !allowed.current) return;
        const { height } = await AdMob.getAdaptiveBannerSize();
        if (!active || !allowed.current) return;
        await BannerLayout.setHeight({ height });
        try {
          if (active && allowed.current) await AdMob.showBanner(options);
        } catch (error) {
          await AdMob.removeBanner();
          await BannerLayout.setHeight({ height: 0 });
          throw error;
        }
      });
      if (uid) void prepare();
      if (!startup.current || !uid) return;
      try {
        await AdMob.loadAppOpen({ adId: ids.appOpen });
        if (!active || !allowed.current || !startup.current || document.visibilityState !== 'visible') {
          finishStartup();
          return;
        }
        const reserved = await reservePromptly();
        if (!reserved || !active || !allowed.current || !startup.current ||
            auth.currentUser?.uid !== uid || document.visibilityState !== 'visible') {
          finishStartup();
          return;
        }
        showing.current = true;
        lastShown.current = performance.now();
        actions.current = 0;
        if (startupTimer.current) clearTimeout(startupTimer.current);
        startupTimer.current = setTimeout(finishStartup, 60_000);
        await AdMob.showAppOpen({ adId: ids.appOpen });
        return;
      } catch (error) {
        console.error('Unable to show an app-open ad:', error);
        showing.current = false;
      }
      finishStartup();
    };
    const setupPromise = setup().catch((error: unknown) => {
      console.error('Unable to initialize Android ads or privacy settings:', error);
      finishStartup();
    });
    return () => {
      active = false;
      allowed.current = false;
      ready.current = false;
      showing.current = false;
      generation.current++;
      pending.current = false;
      preload.current = () => {};
      void setupPromise.then(async () => {
        for (const listener of listeners) await listener.remove();
      }).catch((error: unknown) => console.error('Unable to remove ad listeners:', error));
      enqueueBanner(async () => {
        await AdMob.removeBanner();
        await BannerLayout.setHeight({ height: 0 });
      });
    };
  }, [eligible, user?.uid, consentRevision, finishStartup]);

  const navigate = useCallback((next: NavSection) => {
    if (next === currentSection.current || showing.current) return;
    if (pending.current) {
      generation.current++;
      pending.current = false;
      setSection(next);
      return;
    }
    if (!allowed.current || !user || !adIds) {
      setSection(next);
      return;
    }
    actions.current++;
    const now = performance.now();
    if (now - loadedAt.current >= 55 * 60_000) ready.current = false;
    if (!interstitialDue(actions.current, ready.current, lastShown.current, now)) {
      preload.current();
      setSection(next);
      return;
    }
    pending.current = true;
    const request = ++generation.current;
    const source = currentSection.current;
    const uid = user.uid;
    void (async () => {
      const reserved = await reservePromptly();
      if (request !== generation.current || currentSection.current !== source) return;
      pending.current = false;
      if (reserved && allowed.current && ready.current && auth.currentUser?.uid === uid &&
          document.visibilityState === 'visible') {
        ready.current = false;
        showing.current = true;
        lastShown.current = performance.now();
        actions.current = 0;
        try {
          await AdMob.showInterstitial({ adId: adIds.interstitial });
        } catch (error) {
          console.error('Unable to show an interstitial ad:', error);
          showing.current = false;
          preload.current();
        }
      }
      if (request === generation.current && currentSection.current === source) setSection(next);
    })();
  }, [setSection, user]);

  const showPrivacyOptions = useCallback(async () => {
    setPrivacyPending(true);
    allowed.current = false;
    generation.current++;
    pending.current = false;
    try {
      await AdMob.showPrivacyOptionsForm();
    } catch (error) {
      console.error('Unable to open Android advertising privacy options:', error);
    } finally {
      setPrivacyPending(false);
      setConsentRevision((revision) => revision + 1);
    }
  }, []);

  return { startupPending, navigate, privacyRequired, privacyPending, showPrivacyOptions };
}
