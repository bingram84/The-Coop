const STORAGE_KEY = 'coop_interstitial_pacing_v1';
export const MAX_INTERSTITIALS_PER_DAY = 10;
export const MIN_INTERVAL_MS = 3 * 60 * 1000; // 3 minutes

export interface AdPacingState {
  dateKey: string;
  countToday: number;
  lastShownAt: number;
}

const currentDateKey = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function readAdPacing(): AdPacingState {
  const today = currentDateKey();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { dateKey: today, countToday: 0, lastShownAt: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<AdPacingState>;
    if (parsed.dateKey !== today) {
      return { dateKey: today, countToday: 0, lastShownAt: typeof parsed.lastShownAt === 'number' ? parsed.lastShownAt : 0 };
    }
    return {
      dateKey: today,
      countToday: typeof parsed.countToday === 'number' ? parsed.countToday : 0,
      lastShownAt: typeof parsed.lastShownAt === 'number' ? parsed.lastShownAt : 0,
    };
  } catch {
    return { dateKey: today, countToday: 0, lastShownAt: 0 };
  }
}

export function canShowInterstitial(nowMs: number = Date.now()): boolean {
  const state = readAdPacing();
  if (state.countToday >= MAX_INTERSTITIALS_PER_DAY) return false;
  if (state.lastShownAt > 0 && nowMs - state.lastShownAt < MIN_INTERVAL_MS) return false;
  return true;
}

export function recordInterstitialShown(nowMs: number = Date.now()): AdPacingState {
  const prev = readAdPacing();
  const next: AdPacingState = {
    dateKey: currentDateKey(),
    countToday: prev.countToday + 1,
    lastShownAt: nowMs,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function secondsUntilNextInterstitial(nowMs: number = Date.now()): number {
  const state = readAdPacing();
  if (state.lastShownAt <= 0) return 0;
  const elapsed = nowMs - state.lastShownAt;
  if (elapsed >= MIN_INTERVAL_MS) return 0;
  return Math.ceil((MIN_INTERVAL_MS - elapsed) / 1000);
}
