const NOTIFIED_KEY = 'coop_low_feed_notified_v1';

export type NotificationStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationStatus(): NotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestPushPermission(): Promise<NotificationStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function sendLowFeedNotification(coopId: string, coopName: string, pct: number, lbs: number): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const today = new Date().toISOString().slice(0, 10);
  const sig = `${today}:${coopId}:${Math.floor(pct / 5)}`;
  try {
    const raw = window.sessionStorage.getItem(NOTIFIED_KEY);
    const seen: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (seen.includes(sig)) return false;
    seen.push(sig);
    window.sessionStorage.setItem(NOTIFIED_KEY, JSON.stringify(seen.slice(-30)));
  } catch {
    // Ignore storage issues
  }

  try {
    new Notification(`Low Feed Alert — ${coopName}`, {
      body: `${coopName} is down to ${pct}% (${lbs} lbs remaining). Time to refill feed.`,
      tag: `low-feed-${coopId}`,
    });
    return true;
  } catch {
    return false;
  }
}
