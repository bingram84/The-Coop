import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type FirestoreError,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  PLAN_SPECS,
  addDaysIso,
  makeId,
  todayIso,
  type BirdPurpose,
  type BirdSex,
  type BirdStatus,
  type Coop,
  type CoopPurpose,
  type Farm,
  type MaintenanceCategory,
  type MemberRole,
  type PlanTier,
  type UserProfile,
} from '../types';

function clampStr(val: string, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function ensureUserAndFarm(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  try {
    const snap = await getDoc(userRef);
    const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Homesteader', 80);
    const photoURL = clampStr(user.photoURL || '', 500);
    const email = clampStr(user.email || 'user@example.com', 254);

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      // Refresh private email if missing
      await setDoc(
        privateRef,
        { uid: user.uid, email, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {
        // Ignore non-fatal private merge failure if already synced
      });
      return existing;
    }

    const defaultFarmId = `farm_${user.uid.slice(0, 14)}`;
    const inviteCode = generateInviteCode();
    const farmName = clampStr(`${displayName.split(' ')[0]}'s Homestead`, 80);

    const batch = writeBatch(db);
    const farmRef = doc(db, 'farms', defaultFarmId);
    const inviteRef = doc(db, 'farmInvites', inviteCode);

    batch.set(farmRef, {
      ownerId: user.uid,
      ownerName: displayName,
      name: farmName,
      plan: 'free',
      birdLimit: PLAN_SPECS.free.birdLimit,
      workerLimit: PLAN_SPECS.free.workerLimit,
      inviteCode,
      lowFeedNotifyEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(inviteRef, {
      inviteCode,
      farmId: defaultFarmId,
      ownerId: user.uid,
      farmName,
      active: true,
      createdAt: serverTimestamp(),
    });

    batch.set(userRef, {
      uid: user.uid,
      displayName,
      photoURL,
      defaultFarmId,
      activeFarmId: defaultFarmId,
      joinedFarmIds: [defaultFarmId],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(privateRef, {
      uid: user.uid,
      email,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      uid: user.uid,
      displayName,
      photoURL,
      defaultFarmId,
      activeFarmId: defaultFarmId,
      joinedFarmIds: [defaultFarmId],
    };
  } catch (error) {
    handleFirestoreError(error as FirestoreError, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function switchActiveFarm(uid: string, farmId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeFarmId: farmId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function addJoinedFarmToProfile(uid: string, currentIds: string[], farmId: string): Promise<string[]> {
  const nextIds = Array.from(new Set([...currentIds, farmId])).slice(0, 10);
  try {
    await updateDoc(doc(db, 'users', uid), {
      joinedFarmIds: nextIds,
      activeFarmId: farmId,
      updatedAt: serverTimestamp(),
    });
    return nextIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateFarmSettings(
  farmId: string,
  updates: { name?: string; lowFeedNotifyEnabled?: boolean }
): Promise<void> {
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = clampStr(updates.name, 80) || 'My Homestead';
    if (updates.lowFeedNotifyEnabled !== undefined) payload.lowFeedNotifyEnabled = Boolean(updates.lowFeedNotifyEnabled);
    await updateDoc(doc(db, 'farms', farmId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}`);
  }
}

export async function updateFarmPlan(farmId: string, plan: PlanTier): Promise<void> {
  const spec = PLAN_SPECS[plan];
  try {
    await updateDoc(doc(db, 'farms', farmId), {
      plan,
      birdLimit: spec.birdLimit,
      workerLimit: spec.workerLimit,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}`);
  }
}

export async function rotateFarmInviteCode(farm: Farm): Promise<string> {
  const newCode = generateInviteCode();
  const batch = writeBatch(db);
  batch.update(doc(db, 'farms', farm.id), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'farmInvites', newCode), {
    inviteCode: newCode,
    farmId: farm.id,
    ownerId: farm.ownerId,
    farmName: clampStr(farm.name, 80),
    active: true,
    createdAt: serverTimestamp(),
  });
  if (farm.inviteCode) {
    batch.delete(doc(db, 'farmInvites', farm.inviteCode));
  }
  try {
    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `farmInvites/${newCode}`);
  }
}

export async function submitJoinRequestByCode(
  user: User,
  rawCode: string
): Promise<{ farmId: string; farmName: string }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 6 || code.length > 24) {
    throw new Error('Enter a valid invite code (6–24 letters or numbers).');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'farmInvites', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `farmInvites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('No active farm found for that invite code.');
  }
  const invite = inviteSnap.data() as { farmId: string; farmName: string; ownerId: string; active: boolean };
  if (!invite.active) {
    throw new Error('That invite code is no longer active.');
  }
  if (invite.ownerId === user.uid) {
    throw new Error('You already own this farm.');
  }

  const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Family Worker', 80);
  try {
    await setDoc(doc(db, 'farms', invite.farmId, 'joinRequests', user.uid), {
      farmId: invite.farmId,
      uid: user.uid,
      displayName,
      inviteCode: code,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { farmId: invite.farmId, farmName: invite.farmName };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `farms/${invite.farmId}/joinRequests/${user.uid}`);
  }
}

export async function approveJoinRequest(
  farmId: string,
  ownerUid: string,
  reqUid: string,
  displayName: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'farms', farmId, 'members', reqUid), {
    farmId,
    uid: reqUid,
    displayName: clampStr(displayName, 80) || 'Worker',
    role: 'worker',
    status: 'active',
    addedBy: ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'farms', farmId, 'joinRequests', reqUid), {
    status: 'approved',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `farms/${farmId}/members/${reqUid}`);
  }
}

export async function rejectJoinRequest(farmId: string, reqUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'farms', farmId, 'joinRequests', reqUid), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/joinRequests/${reqUid}`);
  }
}

export async function setMemberStatus(farmId: string, memberUid: string, status: 'active' | 'revoked'): Promise<void> {
  try {
    await updateDoc(doc(db, 'farms', farmId, 'members', memberUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/members/${memberUid}`);
  }
}

export async function removeMember(farmId: string, memberUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'farms', farmId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `farms/${farmId}/members/${memberUid}`);
  }
}

// ---------------- Coops ----------------
export interface CoopInput {
  name: string;
  purpose: CoopPurpose;
  capacity: number;
  feedStockLbs: number;
  feedCapacityLbs: number;
  dailyFeedBurnLbs: number;
  lowFeedThresholdPct: number;
  notes: string;
}

export async function createCoop(farmId: string, ownerUid: string, input: CoopInput): Promise<string> {
  const id = makeId('coop');
  try {
    await setDoc(doc(db, 'farms', farmId, 'coops', id), {
      farmId,
      name: clampStr(input.name, 64) || 'New Coop',
      purpose: input.purpose,
      capacity: Math.max(1, Math.min(50000, Math.round(input.capacity))),
      feedStockLbs: Math.max(0, Math.min(100000, Number(input.feedStockLbs) || 0)),
      feedCapacityLbs: Math.max(1, Math.min(100000, Number(input.feedCapacityLbs) || 50)),
      dailyFeedBurnLbs: Math.max(0, Math.min(5000, Number(input.dailyFeedBurnLbs) || 0)),
      lowFeedThresholdPct: Math.max(5, Math.min(80, Math.round(input.lowFeedThresholdPct || 25))),
      notes: clampStr(input.notes, 500),
      createdBy: ownerUid,
      verificationStatus: 'verified',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `farms/${farmId}/coops/${id}`);
  }
}

export async function updateCoop(farmId: string, coopId: string, input: CoopInput): Promise<void> {
  try {
    await updateDoc(doc(db, 'farms', farmId, 'coops', coopId), {
      name: clampStr(input.name, 64) || 'Coop',
      purpose: input.purpose,
      capacity: Math.max(1, Math.min(50000, Math.round(input.capacity))),
      feedStockLbs: Math.max(0, Math.min(100000, Number(input.feedStockLbs) || 0)),
      feedCapacityLbs: Math.max(1, Math.min(100000, Number(input.feedCapacityLbs) || 50)),
      dailyFeedBurnLbs: Math.max(0, Math.min(5000, Number(input.dailyFeedBurnLbs) || 0)),
      lowFeedThresholdPct: Math.max(5, Math.min(80, Math.round(input.lowFeedThresholdPct || 25))),
      notes: clampStr(input.notes, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/coops/${coopId}`);
  }
}

export async function deleteCoop(farmId: string, coopId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'farms', farmId, 'coops', coopId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `farms/${farmId}/coops/${coopId}`);
  }
}

// ---------------- Birds ----------------
export interface BirdInput {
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
}

export async function createBird(
  farmId: string,
  userUid: string,
  userName: string,
  role: MemberRole,
  input: BirdInput
): Promise<string> {
  const id = makeId('bird');
  const isOwner = role === 'owner';
  try {
    await setDoc(doc(db, 'farms', farmId, 'birds', id), {
      farmId,
      coopId: input.coopId,
      name: clampStr(input.name, 60) || 'Unnamed Bird',
      tagId: clampStr(input.tagId, 32),
      breed: clampStr(input.breed, 64) || 'Mixed Heritage',
      sex: input.sex,
      purpose: input.purpose,
      status: input.status,
      hatchDate: clampStr(input.hatchDate, 20),
      slaughterDate: clampStr(input.slaughterDate || '', 10),
      weightLbs: Math.max(0, Math.min(50, Number(input.weightLbs) || 0)),
      sireId: clampStr(input.sireId, 128),
      damId: clampStr(input.damId, 128),
      notes: clampStr(input.notes, 500),
      createdBy: userUid,
      createdByName: clampStr(userName, 80) || 'Member',
      verificationStatus: isOwner ? 'verified' : 'pending',
      verifiedBy: isOwner ? userUid : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `farms/${farmId}/birds/${id}`);
  }
}

export async function updateBird(farmId: string, birdId: string, input: BirdInput): Promise<void> {
  try {
    await updateDoc(doc(db, 'farms', farmId, 'birds', birdId), {
      coopId: input.coopId,
      name: clampStr(input.name, 60) || 'Bird',
      tagId: clampStr(input.tagId, 32),
      breed: clampStr(input.breed, 64) || 'Mixed Heritage',
      sex: input.sex,
      purpose: input.purpose,
      status: input.status,
      hatchDate: clampStr(input.hatchDate, 20),
      slaughterDate: clampStr(input.slaughterDate || '', 10),
      weightLbs: Math.max(0, Math.min(50, Number(input.weightLbs) || 0)),
      sireId: clampStr(input.sireId, 128),
      damId: clampStr(input.damId, 128),
      notes: clampStr(input.notes, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/birds/${birdId}`);
  }
}

export async function updateBirdSlaughterDate(
  farmId: string,
  birdId: string,
  slaughterDate: string
): Promise<void> {
  const safe = clampStr(slaughterDate, 10);
  if (safe && !/^\d{4}-\d{2}-\d{2}$/.test(safe)) {
    throw new Error('Slaughter date must use YYYY-MM-DD format.');
  }
  try {
    await updateDoc(doc(db, 'farms', farmId, 'birds', birdId), {
      slaughterDate: safe,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/birds/${birdId}`);
  }
}

// ---------------- Egg Logs ----------------
export async function createEggLog(
  farmId: string,
  userUid: string,
  userName: string,
  role: MemberRole,
  input: { coopId: string; count: number; crackedCount: number; date: string; notes: string }
): Promise<void> {
  const id = makeId('egg');
  const isOwner = role === 'owner';
  try {
    await setDoc(doc(db, 'farms', farmId, 'eggLogs', id), {
      farmId,
      coopId: input.coopId,
      count: Math.max(0, Math.min(10000, Math.round(input.count))),
      crackedCount: Math.max(0, Math.min(10000, Math.round(input.crackedCount || 0))),
      date: input.date || todayIso(),
      notes: clampStr(input.notes, 300),
      createdBy: userUid,
      createdByName: clampStr(userName, 80) || 'Member',
      verificationStatus: isOwner ? 'verified' : 'pending',
      verifiedBy: isOwner ? userUid : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `farms/${farmId}/eggLogs/${id}`);
  }
}

// ---------------- Feed Logs (Owner updates coop feed level atomically!) ----------------
export async function createFeedLog(
  farmId: string,
  userUid: string,
  userName: string,
  role: MemberRole,
  coop: Coop,
  input: { type: 'refill' | 'usage'; amountLbs: number; feedBrand: string; costUsd: number; date: string; notes: string }
): Promise<void> {
  const id = makeId('feed');
  const isOwner = role === 'owner';
  const amount = Math.max(0.1, Math.min(50000, Number(input.amountLbs)));

  const batch = writeBatch(db);
  batch.set(doc(db, 'farms', farmId, 'feedLogs', id), {
    farmId,
    coopId: coop.id,
    type: input.type,
    amountLbs: amount,
    feedBrand: clampStr(input.feedBrand, 80),
    costUsd: Math.max(0, Math.min(100000, Number(input.costUsd) || 0)),
    date: input.date || todayIso(),
    notes: clampStr(input.notes, 300),
    createdBy: userUid,
    createdByName: clampStr(userName, 80) || 'Member',
    verificationStatus: isOwner ? 'verified' : 'pending',
    verifiedBy: isOwner ? userUid : '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (isOwner) {
    const delta = input.type === 'refill' ? amount : -amount;
    const nextStock = Math.max(0, Math.min(coop.feedCapacityLbs, Math.round((coop.feedStockLbs + delta) * 10) / 10));
    batch.update(doc(db, 'farms', farmId, 'coops', coop.id), {
      feedStockLbs: nextStock,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `farms/${farmId}/feedLogs/${id}`);
  }
}

export async function verifyFeedLog(
  farmId: string,
  ownerUid: string,
  logId: string,
  coop: Coop | undefined,
  type: 'refill' | 'usage',
  amountLbs: number
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'farms', farmId, 'feedLogs', logId), {
    verificationStatus: 'verified',
    verifiedBy: ownerUid,
    updatedAt: serverTimestamp(),
  });
  if (coop) {
    const delta = type === 'refill' ? amountLbs : -amountLbs;
    const nextStock = Math.max(0, Math.min(coop.feedCapacityLbs, Math.round((coop.feedStockLbs + delta) * 10) / 10));
    batch.update(doc(db, 'farms', farmId, 'coops', coop.id), {
      feedStockLbs: nextStock,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/feedLogs/${logId}`);
  }
}

// ---------------- Meat Logs ----------------
export async function createMeatLog(
  farmId: string,
  userUid: string,
  userName: string,
  role: MemberRole,
  input: {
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
  }
): Promise<void> {
  const id = makeId('meat');
  const isOwner = role === 'owner';
  try {
    await setDoc(doc(db, 'farms', farmId, 'meatLogs', id), {
      farmId,
      coopId: input.coopId,
      birdId: clampStr(input.birdId, 128),
      birdName: clampStr(input.birdName, 80) || 'Batch Entry',
      entryType: input.entryType,
      quantity: Math.max(1, Math.min(5000, Math.round(input.quantity || 1))),
      liveWeightLbs: Math.max(0, Math.min(50000, Number(input.liveWeightLbs) || 0)),
      dressedWeightLbs: Math.max(0, Math.min(50000, Number(input.dressedWeightLbs) || 0)),
      withdrawalCleared: Boolean(input.withdrawalCleared),
      date: input.date || todayIso(),
      notes: clampStr(input.notes, 300),
      createdBy: userUid,
      createdByName: clampStr(userName, 80) || 'Member',
      verificationStatus: isOwner ? 'verified' : 'pending',
      verifiedBy: isOwner ? userUid : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `farms/${farmId}/meatLogs/${id}`);
  }
}

// ---------------- Maintenance Tasks ----------------
export async function createMaintenanceTask(
  farmId: string,
  userUid: string,
  role: MemberRole,
  input: {
    coopId: string;
    title: string;
    category: MaintenanceCategory;
    frequencyDays: number;
    withdrawalDays: number;
    nextDueDate: string;
    notes: string;
  }
): Promise<void> {
  const id = makeId('task');
  const isOwner = role === 'owner';
  try {
    await setDoc(doc(db, 'farms', farmId, 'maintenance', id), {
      farmId,
      coopId: input.coopId,
      title: clampStr(input.title, 100) || 'Coop Task',
      category: input.category,
      frequencyDays: Math.max(1, Math.min(3650, Math.round(input.frequencyDays || 7))),
      withdrawalDays: Math.max(0, Math.min(365, Math.round(input.withdrawalDays || 0))),
      nextDueDate: input.nextDueDate || todayIso(),
      lastCompletedDate: '',
      lastCompletedBy: '',
      notes: clampStr(input.notes, 400),
      createdBy: userUid,
      verificationStatus: isOwner ? 'verified' : 'pending',
      verifiedBy: isOwner ? userUid : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `farms/${farmId}/maintenance/${id}`);
  }
}

export async function completeMaintenanceTask(
  farmId: string,
  userUid: string,
  userName: string,
  role: MemberRole,
  taskId: string,
  frequencyDays: number
): Promise<void> {
  const today = todayIso();
  const nextDueDate = addDaysIso(today, Math.max(1, frequencyDays));
  const isOwner = role === 'owner';
  try {
    await updateDoc(doc(db, 'farms', farmId, 'maintenance', taskId), {
      lastCompletedDate: today,
      lastCompletedBy: clampStr(userName, 80) || 'Member',
      nextDueDate,
      verificationStatus: isOwner ? 'verified' : 'pending',
      verifiedBy: isOwner ? userUid : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/maintenance/${taskId}`);
  }
}

// ---------------- Generic Owner Verify & Delete ----------------
export async function verifyRecord(
  farmId: string,
  ownerUid: string,
  subcollection: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance',
  docId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'farms', farmId, subcollection, docId), {
      verificationStatus: 'verified',
      verifiedBy: ownerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farms/${farmId}/${subcollection}/${docId}`);
  }
}

export async function deleteRecord(
  farmId: string,
  subcollection: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance',
  docId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'farms', farmId, subcollection, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `farms/${farmId}/${subcollection}/${docId}`);
  }
}

// ---------------- Explicit User-Triggered Sample Homestead Seeder ----------------
export async function seedSampleHomestead(
  farmId: string,
  ownerUid: string,
  ownerName: string
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const safeName = clampStr(ownerName, 80) || 'Owner';

  const coopLayers = 'coop_layers_main';
  const coopMeat = 'coop_broiler_barn';
  const coopBreed = 'coop_breeding_pen';

  batch.set(doc(db, 'farms', farmId, 'coops', coopLayers), {
    farmId,
    name: 'Layer Tractor',
    purpose: 'layer',
    capacity: 20,
    feedStockLbs: 18,
    feedCapacityLbs: 80,
    dailyFeedBurnLbs: 4.5,
    lowFeedThresholdPct: 25,
    notes: 'Mobile pasture tractor rotated every 4 days onto fresh clover.',
    createdBy: ownerUid,
    verificationStatus: 'verified',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'farms', farmId, 'coops', coopMeat), {
    farmId,
    name: 'Broiler House',
    purpose: 'meat',
    capacity: 30,
    feedStockLbs: 92,
    feedCapacityLbs: 120,
    dailyFeedBurnLbs: 9.0,
    lowFeedThresholdPct: 25,
    notes: 'Dedicated meat batch pen separated for 20% finisher ration.',
    createdBy: ownerUid,
    verificationStatus: 'verified',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'farms', farmId, 'coops', coopBreed), {
    farmId,
    name: 'Heritage Breeding Pen',
    purpose: 'breeding',
    capacity: 10,
    feedStockLbs: 42,
    feedCapacityLbs: 60,
    dailyFeedBurnLbs: 2.2,
    lowFeedThresholdPct: 25,
    notes: 'Isolated sire/dam pedigree pen for hatching egg collection.',
    createdBy: ownerUid,
    verificationStatus: 'verified',
    createdAt: now,
    updatedAt: now,
  });

  // 3-Generation Lineage Birds (8 birds)
  const birdsSeed = [
    { id: 'bird_red_duke', coopId: coopBreed, name: 'Duke', tagId: 'BR-001', breed: 'Rhode Island Red', sex: 'rooster', purpose: 'breeding', status: 'active', hatchDate: '2024-03-14', weightLbs: 8.6, sireId: '', damId: '', notes: 'Foundation sire. Calm temperament, strong keel.' },
    { id: 'bird_penny', coopId: coopBreed, name: 'Penny', tagId: 'BR-002', breed: 'Barred Rock', sex: 'hen', purpose: 'dual', status: 'active', hatchDate: '2024-04-02', weightLbs: 6.4, sireId: '', damId: '', notes: 'Foundation dam. Consistent 5-6 eggs/week.' },
    { id: 'bird_copper', coopId: coopLayers, name: 'Copper', tagId: 'LY-011', breed: 'RIR x Barred Rock', sex: 'rooster', purpose: 'breeding', status: 'active', hatchDate: '2025-02-18', weightLbs: 8.1, sireId: 'bird_red_duke', damId: 'bird_penny', notes: 'F1 generation sire selected for pasture foraging.' },
    { id: 'bird_maple', coopId: coopLayers, name: 'Maple', tagId: 'LY-012', breed: 'Olive Egger', sex: 'hen', purpose: 'layer', status: 'active', hatchDate: '2025-02-20', weightLbs: 5.5, sireId: '', damId: '', notes: 'Lays speckled deep olive eggs.' },
    { id: 'bird_clover', coopId: coopLayers, name: 'Clover', tagId: 'LY-014', breed: 'RIR x Barred Rock', sex: 'hen', purpose: 'layer', status: 'active', hatchDate: '2025-02-18', weightLbs: 5.9, sireId: 'bird_red_duke', damId: 'bird_penny', notes: 'Daughter of Duke & Penny. Heavy winter layer.' },
    { id: 'bird_willow', coopId: coopLayers, name: 'Willow', tagId: 'LY-021', breed: 'Heritage Mix', sex: 'pullet', purpose: 'layer', status: 'active', hatchDate: '2026-06-11', weightLbs: 4.1, sireId: 'bird_copper', damId: 'bird_maple', notes: 'F2 pullet showing olive shell trait.' },
    { id: 'bird_atlas', coopId: coopMeat, name: 'Atlas', tagId: 'MT-004', breed: 'Cornish Cross', sex: 'cockerel', purpose: 'meat', status: 'active', hatchDate: '2026-10-28', slaughterDate: addDaysIso(todayIso(), 9), weightLbs: 6.8, sireId: 'bird_copper', damId: 'bird_clover', notes: 'Fast-growing dual-purpose cockerel.' },
    { id: 'bird_sorrel', coopId: coopBreed, name: 'Sorrel', tagId: 'BR-009', breed: 'Heritage Mix', sex: 'chick', purpose: 'breeding', status: 'active', hatchDate: '2026-11-15', weightLbs: 1.2, sireId: 'bird_copper', damId: 'bird_maple', notes: 'F2 chick retained for spring breeding.' },
  ];

  for (const b of birdsSeed) {
    batch.set(doc(db, 'farms', farmId, 'birds', b.id), {
      farmId,
      ...b,
      createdBy: ownerUid,
      createdByName: safeName,
      verificationStatus: 'verified',
      verifiedBy: ownerUid,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Commit first batch (11 docs)
  await batch.commit();

  // Second batch for logs & maintenance
  const batch2 = writeBatch(db);
  const today = todayIso();
  const eggCounts = [11, 13, 10, 14, 12, 15, 13];
  eggCounts.forEach((count, i) => {
    const dt = addDaysIso(today, -(6 - i));
    batch2.set(doc(db, 'farms', farmId, 'eggLogs', `egg_seed_${i}`), {
      farmId,
      coopId: i % 3 === 0 ? coopBreed : coopLayers,
      count,
      crackedCount: i === 2 ? 1 : 0,
      date: dt,
      notes: i === 6 ? 'Morning basket collected before 9 AM.' : '',
      createdBy: ownerUid,
      createdByName: safeName,
      verificationStatus: 'verified',
      verifiedBy: ownerUid,
      createdAt: now,
      updatedAt: now,
    });
  });

  batch2.set(doc(db, 'farms', farmId, 'feedLogs', 'feed_seed_1'), {
    farmId,
    coopId: coopMeat,
    type: 'refill',
    amountLbs: 50,
    feedBrand: 'Organic Broiler 20%',
    costUsd: 29.5,
    date: addDaysIso(today, -3),
    notes: 'Two 25 lb bags topped off.',
    createdBy: ownerUid,
    createdByName: safeName,
    verificationStatus: 'verified',
    verifiedBy: ownerUid,
    createdAt: now,
    updatedAt: now,
  });

  batch2.set(doc(db, 'farms', farmId, 'feedLogs', 'feed_seed_2'), {
    farmId,
    coopId: coopLayers,
    type: 'usage',
    amountLbs: 15,
    feedBrand: 'Layer Pellet 16%',
    costUsd: 0,
    date: addDaysIso(today, -1),
    notes: 'Weekly feeder consumption — running low!',
    createdBy: ownerUid,
    createdByName: safeName,
    verificationStatus: 'verified',
    verifiedBy: ownerUid,
    createdAt: now,
    updatedAt: now,
  });

  batch2.set(doc(db, 'farms', farmId, 'meatLogs', 'meat_seed_1'), {
    farmId,
    coopId: coopMeat,
    birdId: '',
    birdName: 'Autumn Broiler Batch A',
    entryType: 'harvest',
    quantity: 4,
    liveWeightLbs: 31.2,
    dressedWeightLbs: 22.8,
    withdrawalCleared: true,
    date: addDaysIso(today, -10),
    notes: 'Clean chill down to 36°F, vacuum sealed.',
    createdBy: ownerUid,
    createdByName: safeName,
    verificationStatus: 'verified',
    verifiedBy: ownerUid,
    createdAt: now,
    updatedAt: now,
  });

  batch2.set(doc(db, 'farms', farmId, 'meatLogs', 'meat_seed_2'), {
    farmId,
    coopId: coopMeat,
    birdId: 'bird_atlas',
    birdName: 'Atlas',
    entryType: 'weight_check',
    quantity: 1,
    liveWeightLbs: 6.8,
    dressedWeightLbs: 0,
    withdrawalCleared: true,
    date: addDaysIso(today, -2),
    notes: 'Week 7 weigh-in on pasture ration.',
    createdBy: ownerUid,
    createdByName: safeName,
    verificationStatus: 'verified',
    verifiedBy: ownerUid,
    createdAt: now,
    updatedAt: now,
  });

  const tasksSeed = [
    { id: 'task_seed_1', coopId: coopLayers, title: 'Move Layer Tractor to Fresh Pasture', category: 'cleaning', frequencyDays: 4, withdrawalDays: 0, nextDueDate: today, lastCompletedDate: addDaysIso(today, -4), lastCompletedBy: safeName, notes: 'Shift north paddock row.' },
    { id: 'task_seed_2', coopId: coopLayers, title: 'Sanitize Nipple Waterers', category: 'water', frequencyDays: 7, withdrawalDays: 0, nextDueDate: addDaysIso(today, -1), lastCompletedDate: addDaysIso(today, -8), lastCompletedBy: safeName, notes: 'Scrub algae & flush lines.' },
    { id: 'task_seed_3', coopId: coopMeat, title: 'Deep Pine Shavings Bedding Refresh', category: 'cleaning', frequencyDays: 14, withdrawalDays: 0, nextDueDate: addDaysIso(today, 3), lastCompletedDate: addDaysIso(today, -11), lastCompletedBy: safeName, notes: 'Spread 2 bales + hydrated lime under roosts.' },
    { id: 'task_seed_4', coopId: coopBreed, title: 'Mite & Roost Inspection', category: 'health', frequencyDays: 14, withdrawalDays: 7, nextDueDate: addDaysIso(today, 6), lastCompletedDate: addDaysIso(today, -8), lastCompletedBy: safeName, notes: 'Check vent feathers & roost crevices at dusk.' },
  ];

  for (const t of tasksSeed) {
    batch2.set(doc(db, 'farms', farmId, 'maintenance', t.id), {
      farmId,
      ...t,
      createdBy: ownerUid,
      verificationStatus: 'verified',
      verifiedBy: ownerUid,
      createdAt: now,
      updatedAt: now,
    });
  }

  await batch2.commit();
}
