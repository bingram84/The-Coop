import type { Timestamp } from 'firebase/firestore';

export type PlanTier = 'free' | 'plus' | 'pro';
export type MemberRole = 'owner' | 'worker';
export type VerificationStatus = 'verified' | 'pending';
export type CoopPurpose = 'layer' | 'meat' | 'dual' | 'breeding' | 'brooder';
export type BirdSex = 'hen' | 'rooster' | 'pullet' | 'cockerel' | 'chick';
export type BirdPurpose = 'layer' | 'meat' | 'dual' | 'breeding';
export type BirdStatus = 'active' | 'broody' | 'quarantined' | 'harvested' | 'sold' | 'deceased';
export type MaintenanceCategory = 'cleaning' | 'water' | 'health' | 'biosecurity' | 'feed' | 'repair';

export type NavSection =
  | 'dashboard'
  | 'coops'
  | 'eggs'
  | 'feed'
  | 'meat'
  | 'flock'
  | 'rabbits'
  | 'schedule'
  | 'team';

export interface PlanSpec {
  id: PlanTier;
  name: string;
  tagline: string;
  priceMonthly: number;
  priceLabel: string;
  birdLimit: number;
  birdLimitLabel: string;
  workerLimit: number;
  workerLimitLabel: string;
  adsRemoved: boolean;
  features: string[];
}

export const PLAN_SPECS: Record<PlanTier, PlanSpec> = {
  free: {
    id: 'free',
    name: 'Starter',
    tagline: 'For backyard flocks',
    priceMonthly: 0,
    priceLabel: '$0 / month',
    birdLimit: 25,
    birdLimitLabel: '25 birds',
    workerLimit: 2,
    workerLimitLabel: '2 workers',
    adsRemoved: false,
    features: [
      'Up to 25 named birds',
      'Up to 2 coop workers while billing is unavailable',
      'Multiple coops, eggs, feed & meat logs',
      'Family tree & maintenance schedules',
      'Ad-supported when advertising is available',
    ],
  },
  plus: {
    id: 'plus',
    name: 'Homestead Plus',
    tagline: 'For growing family farms',
    priceMonthly: 9.99,
    priceLabel: '$9.99 / month',
    birdLimit: 100,
    birdLimitLabel: '100 birds',
    workerLimit: 2,
    workerLimitLabel: '2 workers',
    adsRemoved: true,
    features: [
      'Ad-free experience',
      'Up to 100 named birds',
      'Up to 2 coop worker accounts',
      'Owner approval queue for worker changes',
      'CSV & JSON record exports + in-app alerts',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Commercial Pro',
    tagline: 'For full-scale operations',
    priceMonthly: 14.99,
    priceLabel: '$14.99 / month',
    birdLimit: 999999,
    birdLimitLabel: 'Unlimited birds',
    workerLimit: 9999,
    workerLimitLabel: 'Unlimited workers',
    adsRemoved: true,
    features: [
      'Ad-free experience',
      'Unlimited birds & lineage depth',
      'Unlimited coop worker accounts',
      'Multi-coop feed alerts & verification audit',
      'Hands-free voice logging & data exports',
    ],
  },
};

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  defaultFarmId: string;
  activeFarmId: string;
  joinedFarmIds: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Farm {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  plan: PlanTier;
  birdLimit: number;
  workerLimit: number;
  inviteCode: string;
  lowFeedNotifyEnabled: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FarmMember {
  id: string;
  farmId: string;
  uid: string;
  displayName: string;
  role: 'worker';
  status: 'active' | 'revoked';
  addedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface JoinRequest {
  id: string;
  farmId: string;
  uid: string;
  displayName: string;
  inviteCode: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Coop {
  id: string;
  farmId: string;
  name: string;
  purpose: CoopPurpose;
  capacity: number;
  feedStockLbs: number;
  feedCapacityLbs: number;
  dailyFeedBurnLbs: number;
  lowFeedThresholdPct: number;
  notes: string;
  createdBy: string;
  verificationStatus: VerificationStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Bird {
  id: string;
  farmId: string;
  coopId: string;
  name: string;
  tagId: string;
  breed: string;
  sex: BirdSex;
  purpose: BirdPurpose;
  status: BirdStatus;
  hatchDate: string;
  slaughterDate?: string;
  weightLbs: number;
  sireId: string;
  damId: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Hutch {
  id: string;
  farmId: string;
  name: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type RabbitBreedingStatus = 'not_breeding' | 'breeding' | 'bred' | 'has_litter';

export interface Rabbit {
  id: string;
  farmId: string;
  hutchId: string;
  name: string;
  breed: string;
  sex: 'doe' | 'buck' | 'unknown';
  breedingStatus: RabbitBreedingStatus;
  bredDate: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RabbitLitter {
  id: string;
  farmId: string;
  hutchId: string;
  damId: string;
  sireId: string;
  birthDate: string;
  kitCount: number;
  targetAgeWeeks: number;
  notes: string;
  createdBy: string;
  createdByName: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface EggLog {
  id: string;
  farmId: string;
  coopId: string;
  count: number;
  crackedCount: number;
  date: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FeedLog {
  id: string;
  farmId: string;
  coopId: string;
  type: 'refill' | 'usage';
  amountLbs: number;
  feedBrand: string;
  costUsd: number;
  date: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MeatLog {
  id: string;
  farmId: string;
  coopId: string;
  birdId: string;
  birdName: string;
  entryType: 'harvest' | 'weight_check';
  quantity: number;
  liveWeightLbs: number;
  dressedWeightLbs: number;
  withdrawalCleared: boolean;
  date: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MaintenanceTask {
  id: string;
  farmId: string;
  coopId: string;
  title: string;
  category: MaintenanceCategory;
  frequencyDays: number;
  withdrawalDays: number;
  nextDueDate: string;
  lastCompletedDate: string;
  lastCompletedBy: string;
  lastCompletedByUid?: string;
  notes: string;
  createdBy: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const todayIso = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const addDaysIso = (dateStr: string, days: number): string => {
  const parts = dateStr.split('-').map(Number);
  const dt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const makeId = (prefix: string): string => {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
};

export const feedPct = (coop: Coop): number => {
  if (!coop.feedCapacityLbs || coop.feedCapacityLbs <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((coop.feedStockLbs / coop.feedCapacityLbs) * 100)));
};

export const isLowFeed = (coop: Coop): boolean => feedPct(coop) <= coop.lowFeedThresholdPct;

export const daysRemainingFeed = (coop: Coop): number | null => {
  if (!coop.dailyFeedBurnLbs || coop.dailyFeedBurnLbs <= 0) return null;
  return Math.max(0, Math.round((coop.feedStockLbs / coop.dailyFeedBurnLbs) * 10) / 10);
};

export const daysUntilIso = (dateStr?: string): number | null => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

export const formatSlaughterCountdown = (dateStr?: string): string => {
  const days = daysUntilIso(dateStr);
  if (days === null) return '';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days}d`;
};
