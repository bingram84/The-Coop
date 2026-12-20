import type { Coop, MaintenanceTask, NavSection } from '../types';

export type ParsedVoiceAction =
  | { type: 'navigate'; section: NavSection; reply: string }
  | { type: 'log_eggs'; count: number; coopId?: string; coopName?: string; reply: string }
  | { type: 'log_feed'; feedType: 'refill' | 'usage'; amountLbs: number; coopId?: string; coopName?: string; reply: string }
  | { type: 'log_meat'; liveWeightLbs: number; dressedWeightLbs: number; coopId?: string; coopName?: string; reply: string }
  | { type: 'complete_task'; taskId: string; taskTitle: string; reply: string }
  | { type: 'read_status'; reply: string }
  | { type: 'unknown'; transcript: string; reply: string };

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  dozen: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  hundred: 100,
};

function extractNumber(text: string): number | null {
  const numeric = text.match(/(\d+(?:\.\d+)?)/);
  if (numeric) return Number(numeric[1]);
  const tokens = text.toLowerCase().split(/\s+/);
  for (const tok of tokens) {
    if (tok in NUMBER_WORDS) return NUMBER_WORDS[tok];
  }
  return null;
}

function matchCoop(text: string, coops: Coop[]): Coop | undefined {
  const lower = text.toLowerCase();
  const sorted = [...coops].sort((a, b) => b.name.length - a.name.length);
  for (const c of sorted) {
    if (lower.includes(c.name.toLowerCase())) return c;
  }
  // Partial keyword match
  for (const c of sorted) {
    const words = c.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
    if (words.some((w) => lower.includes(w))) return c;
  }
  return undefined;
}

export function parseVoiceCommand(
  rawTranscript: string,
  coops: Coop[],
  tasks: MaintenanceTask[]
): ParsedVoiceAction {
  const text = rawTranscript.trim();
  const lower = text.toLowerCase();

  // Status readback
  if (
    lower.includes('read status') ||
    lower.includes('coop status') ||
    lower.includes('how much feed') ||
    lower.includes('feed level') ||
    lower.includes('low feed')
  ) {
    return { type: 'read_status', reply: 'Reading current feed and flock status.' };
  }

  // Navigation commands
  const navMap: Array<{ keywords: string[]; section: NavSection; label: string }> = [
    { keywords: ['dashboard', 'overview', 'home'], section: 'dashboard', label: 'Dashboard' },
    { keywords: ['coops', 'pens', 'houses', 'show coop'], section: 'coops', label: 'Coops' },
    { keywords: ['show eggs', 'open eggs', 'egg log'], section: 'eggs', label: 'Egg Logs' },
    { keywords: ['show feed', 'open feed', 'feed level'], section: 'feed', label: 'Feed Inventory' },
    { keywords: ['show meat', 'open meat', 'harvest'], section: 'meat', label: 'Meat Production' },
    { keywords: ['flock', 'family tree', 'pedigree', 'progeny', 'chickens'], section: 'flock', label: 'Flock & Lineage' },
    { keywords: ['schedule', 'maintenance', 'chores', 'tasks'], section: 'schedule', label: 'Schedules' },
    { keywords: ['team', 'workers', 'plan', 'subscription', 'billing', 'export'], section: 'team', label: 'Team & Plans' },
  ];
  for (const item of navMap) {
    if (
      (lower.includes('go to') || lower.includes('open') || lower.includes('show')) &&
      item.keywords.some((kw) => lower.includes(kw))
    ) {
      return { type: 'navigate', section: item.section, reply: `Opening ${item.label}.` };
    }
  }

  // Egg logging
  if (lower.includes('egg')) {
    const qty = extractNumber(lower);
    if (qty !== null && qty > 0 && qty <= 1000) {
      const coop = matchCoop(lower, coops);
      return {
        type: 'log_eggs',
        count: Math.round(qty),
        coopId: coop?.id,
        coopName: coop?.name,
        reply: `Logging ${Math.round(qty)} eggs${coop ? ` for ${coop.name}` : ''}.`,
      };
    }
  }

  // Feed logging
  if (lower.includes('feed') || lower.includes('refill') || lower.includes('bag')) {
    const qty = extractNumber(lower);
    if (qty !== null && qty > 0 && qty <= 10000) {
      const isUsage = lower.includes('use') || lower.includes('used') || lower.includes('subtract') || lower.includes('spent');
      const feedType: 'refill' | 'usage' = isUsage ? 'usage' : 'refill';
      const coop = matchCoop(lower, coops);
      return {
        type: 'log_feed',
        feedType,
        amountLbs: qty,
        coopId: coop?.id,
        coopName: coop?.name,
        reply: `Logging ${qty} pounds feed ${feedType}${coop ? ` for ${coop.name}` : ''}.`,
      };
    }
  }

  // Meat logging
  if (lower.includes('meat') || lower.includes('dressed') || lower.includes('harvest') || lower.includes('butcher')) {
    const qty = extractNumber(lower);
    if (qty !== null && qty > 0 && qty <= 5000) {
      const coop = matchCoop(lower, coops);
      const dressed = Math.round(qty * 0.72 * 10) / 10;
      return {
        type: 'log_meat',
        liveWeightLbs: qty,
        dressedWeightLbs: dressed,
        coopId: coop?.id,
        coopName: coop?.name,
        reply: `Logging meat harvest, ${qty} lbs live weight (${dressed} lbs est. dressed)${coop ? ` in ${coop.name}` : ''}.`,
      };
    }
  }

  // Maintenance task completion
  if (lower.includes('done') || lower.includes('complete') || lower.includes('finished') || lower.includes('mark')) {
    for (const task of tasks) {
      const words = task.title.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
      if (words.some((w) => lower.includes(w))) {
        return {
          type: 'complete_task',
          taskId: task.id,
          taskTitle: task.title,
          reply: `Marking "${task.title}" complete.`,
        };
      }
    }
  }

  return {
    type: 'unknown',
    transcript: text,
    reply: `Try saying "Log 12 eggs from Layer Tractor", "Refill 50 pounds feed", or "Read status".`,
  };
}

export function speakFeedback(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}
