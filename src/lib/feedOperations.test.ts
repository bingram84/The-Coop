import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { applyFeedOperation } from './feedOperations';
import type { FeedOperation } from './feedQueue';
import { watchAvailableFarms, type AvailableFarm } from './farmAccess';
import { saveCoopUpdate } from './coopOperations';

let environment: RulesTestEnvironment;
const apps: FirebaseApp[] = [];

before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run this test with the Firestore emulator.');
  environment = await initializeTestEnvironment({
    projectId: 'demo-the-coop',
    firestore: { rules: await readFile('firestore.rules', 'utf8') },
  });
});

after(async () => {
  await Promise.all(apps.map((app) => deleteApp(app)));
  await environment?.cleanup();
});

beforeEach(async () => {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const now = Timestamp.now();
    await setDoc(doc(db, 'farms', 'farm'), {
      ownerId: 'owner', ownerName: 'Owner', name: 'Farm', plan: 'plus',
      birdLimit: 100, workerLimit: 2, inviteCode: 'ABCDEFGH',
      lowFeedNotifyEnabled: true, createdAt: now, updatedAt: now,
    });
    await setDoc(doc(db, 'farms', 'farm', 'coops', 'coop'), {
      farmId: 'farm', name: 'Coop', purpose: 'layer', capacity: 20,
      feedStockLbs: 40, feedCapacityLbs: 100, dailyFeedBurnLbs: 1,
      lowFeedThresholdPct: 25, notes: '', createdBy: 'owner',
      verificationStatus: 'verified', createdAt: now, updatedAt: now,
    });
    await setDoc(doc(db, 'farms', 'farm', 'members', 'worker'), {
      farmId: 'farm', uid: 'worker', displayName: 'Worker', role: 'worker',
      status: 'active', addedBy: 'owner', createdAt: now, updatedAt: now,
    });
  });
});

const create = (id: string, uid: 'owner' | 'worker', role: 'owner' | 'worker'): FeedOperation => ({
  id, uid, farmId: 'farm', createdAt: 1, kind: 'create', logId: `log-${id}`,
  coopId: 'coop', userName: uid, role,
  input: { type: 'refill', amountLbs: 10, feedBrand: '', costUsd: 0, date: '2026-12-20', notes: '' },
});

const userDb = (uid: string) => {
  const app = initializeApp({ projectId: 'demo-the-coop' }, `${uid}-${crypto.randomUUID()}`);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 18080, { mockUserToken: { sub: uid, email_verified: true } });
  return db;
};
const ownerDb = () => userDb('owner');
const workerDb = () => userDb('worker');

test('rabbit records require a hutch and enforce worker review and owner verification', async () => {
  const owner = ownerDb();
  const worker = workerDb();
  const hutchData = { farmId: 'farm', name: 'Hutch A', notes: '', createdBy: 'owner', createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  await assert.rejects(setDoc(doc(worker, 'farms', 'farm', 'hutches', 'hutch'), { ...hutchData, createdBy: 'worker' }));
  await setDoc(doc(owner, 'farms', 'farm', 'hutches', 'hutch'), hutchData);
  const rabbit = {
    farmId: 'farm', hutchId: 'hutch', name: 'Clover', breed: '', sex: 'doe', breedingStatus: 'bred',
    bredDate: '2026-12-01', notes: '', createdBy: 'worker', createdByName: 'Worker',
    verificationStatus: 'pending', verifiedBy: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  const workerRabbit = doc(worker, 'farms', 'farm', 'rabbits', 'rabbit');
  await assert.rejects(setDoc(workerRabbit, { ...rabbit, hutchId: 'missing' }));
  await setDoc(workerRabbit, rabbit);
  await assert.rejects(updateDoc(workerRabbit, { verificationStatus: 'verified', verifiedBy: 'worker', updatedAt: serverTimestamp() }));
  await updateDoc(workerRabbit, { name: 'Clover Doe', updatedAt: serverTimestamp() });
  await updateDoc(doc(owner, 'farms', 'farm', 'rabbits', 'rabbit'), {
    verificationStatus: 'verified', verifiedBy: 'owner', updatedAt: serverTimestamp(),
  });
  await assert.rejects(updateDoc(workerRabbit, { name: 'Changed', updatedAt: serverTimestamp() }));
  await assert.rejects(getDoc(doc(userDb('outsider'), 'farms', 'farm', 'rabbits', 'rabbit')));
});

test('litter records reject invalid counts and target ages', async () => {
  const owner = ownerDb();
  await setDoc(doc(owner, 'farms', 'farm', 'hutches', 'hutch'), {
    farmId: 'farm', name: 'Hutch', notes: '', createdBy: 'owner', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  const litter = {
    farmId: 'farm', hutchId: 'hutch', damId: '', sireId: '', birthDate: '2026-12-01',
    kitCount: 6, targetAgeWeeks: 10, notes: '', createdBy: 'owner', createdByName: 'Owner',
    verificationStatus: 'verified', verifiedBy: 'owner', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  const ref = doc(owner, 'farms', 'farm', 'rabbitLitters', 'litter');
  await assert.rejects(setDoc(ref, { ...litter, targetAgeWeeks: 0 }));
  await assert.rejects(setDoc(ref, { ...litter, kitCount: 1.5 }));
  await setDoc(ref, litter);
  assert.equal((await getDoc(ref)).data()?.kitCount, 6);
});

test('new account initialization succeeds atomically and is blocked by a deletion lock', async () => {
  const db = userDb('new-user');
  const createAccount = () => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'farms', 'new-farm'), {
      ownerId: 'new-user', ownerName: 'New User', name: 'New Farm', plan: 'free',
      birdLimit: 25, workerLimit: 2, inviteCode: 'NEWCODE1',
      lowFeedNotifyEnabled: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'farmInvites', 'NEWCODE1'), {
      inviteCode: 'NEWCODE1', farmId: 'new-farm', ownerId: 'new-user',
      farmName: 'New Farm', active: true, createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', 'new-user'), {
      uid: 'new-user', displayName: 'New User', photoURL: '', defaultFarmId: 'new-farm',
      activeFarmId: 'new-farm', joinedFarmIds: ['new-farm'],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', 'new-user', 'private', 'info'), {
      uid: 'new-user', email: 'new@example.com', updatedAt: serverTimestamp(),
    });
    return batch.commit();
  };
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'accountDeletionLocks', 'new-user'), { pending: true });
  });
  await assert.rejects(createAccount());
  await environment.withSecurityRulesDisabled(async (context) => {
    const adminDb = context.firestore();
    assert.equal((await getDoc(doc(adminDb, 'farms', 'new-farm'))).exists(), false);
    assert.equal((await getDoc(doc(adminDb, 'farmInvites', 'NEWCODE1'))).exists(), false);
    await deleteDoc(doc(adminDb, 'accountDeletionLocks', 'new-user'));
  });
  await createAccount();
  assert.equal((await getDoc(doc(db, 'users', 'new-user'))).exists(), true);
  assert.equal((await getDoc(doc(db, 'farms', 'new-farm'))).exists(), true);
});

test('concurrent owner entries do not lose updates; retries remain idempotent after deletion', async () => {
  const db = ownerDb();
  const a = create('op-a', 'owner', 'owner');
  const b = create('op-b', 'owner', 'owner');
  await Promise.all([applyFeedOperation(db, a), applyFeedOperation(db, b)]);
  await applyFeedOperation(db, a);
  assert.equal((await getDoc(doc(db, 'farms', 'farm', 'coops', 'coop'))).data()?.feedStockLbs, 60);
  await deleteDoc(doc(db, 'farms', 'farm', 'feedLogs', a.logId));
  await applyFeedOperation(db, a);
  assert.equal((await getDoc(doc(db, 'farms', 'farm', 'feedLogs', a.logId))).exists(), false);
  assert.equal((await getDoc(doc(db, 'farms', 'farm', 'coops', 'coop'))).data()?.feedStockLbs, 60);
});

test('worker entries do not change stock until verified, even with repeated verification', async () => {
  const worker = workerDb();
  const owner = ownerDb();
  const entry = create('op-worker', 'worker', 'worker');
  await applyFeedOperation(worker, entry);
  assert.equal((await getDoc(doc(owner, 'farms', 'farm', 'coops', 'coop'))).data()?.feedStockLbs, 40);
  const verify: FeedOperation = {
    id: 'verify-first', uid: 'owner', farmId: 'farm', createdAt: 2, kind: 'verify', logId: entry.logId,
  };
  await Promise.all([applyFeedOperation(owner, verify), applyFeedOperation(owner, { ...verify, id: 'verify-second' })]);
  assert.equal((await getDoc(doc(owner, 'farms', 'farm', 'coops', 'coop'))).data()?.feedStockLbs, 50);
  assert.equal((await getDoc(doc(owner, 'farms', 'farm', 'feedLogs', entry.logId))).data()?.verificationStatus, 'verified');
});

test('worker cannot create an owner feed entry', async () => {
  await assert.rejects(applyFeedOperation(workerDb(), create('op-forged', 'worker', 'owner')));
  assert.equal((await getDoc(doc(ownerDb(), 'farms', 'farm', 'coops', 'coop'))).data()?.feedStockLbs, 40);
});

test('anonymized records remain editable without allowing forged anonymous creation', async () => {
  const owner = ownerDb();
  const coop = doc(owner, 'farms', 'farm', 'coops', 'coop');
  await environment.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'farms', 'farm', 'coops', 'coop'), { createdBy: '' });
  });
  await updateDoc(coop, { name: 'Updated coop', updatedAt: serverTimestamp() });
  const existing = (await getDoc(coop)).data();
  assert.equal(existing?.createdBy, '');
  await assert.rejects(setDoc(doc(owner, 'farms', 'farm', 'coops', 'forged'), {
    ...existing, createdBy: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
});

test('maintenance completion attributes the actual user and rejects legacy or forged attribution', async () => {
  const owner = ownerDb();
  const worker = workerDb();
  const task = doc(owner, 'farms', 'farm', 'maintenance', 'task');
  const taskData = {
    farmId: 'farm', coopId: 'coop', title: 'Clean', category: 'cleaning',
    frequencyDays: 7, withdrawalDays: 0, nextDueDate: '2026-12-20',
    lastCompletedDate: '', lastCompletedBy: '', lastCompletedByUid: '', notes: '',
    createdBy: 'owner', verificationStatus: 'verified', verifiedBy: 'owner',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  await assert.rejects(setDoc(task, {
    ...taskData, lastCompletedDate: '2026-12-19', lastCompletedBy: 'Owner',
  }));
  await setDoc(task, taskData);
  const workerTask = doc(worker, 'farms', 'farm', 'maintenance', 'task');
  const completion = {
    lastCompletedDate: '2026-12-20', lastCompletedBy: 'Worker',
    nextDueDate: '2026-12-27', verificationStatus: 'pending', verifiedBy: '',
    updatedAt: serverTimestamp(),
  };
  await assert.rejects(updateDoc(workerTask, completion));
  await assert.rejects(updateDoc(workerTask, { ...completion, lastCompletedByUid: 'owner' }));
  await updateDoc(workerTask, { ...completion, lastCompletedByUid: 'worker' });
  await updateDoc(task, {
    verificationStatus: 'verified', verifiedBy: 'owner', updatedAt: serverTimestamp(),
  });
  assert.equal((await getDoc(task)).data()?.lastCompletedByUid, 'worker');
});

test('a different worker cannot reschedule a task while retaining the previous completion attribution', async () => {
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const now = Timestamp.now();
    await setDoc(doc(db, 'farms', 'farm', 'members', 'worker2'), {
      farmId: 'farm', uid: 'worker2', displayName: 'Worker', role: 'worker',
      status: 'active', addedBy: 'owner', createdAt: now, updatedAt: now,
    });
    await setDoc(doc(db, 'farms', 'farm', 'maintenance', 'task'), {
      farmId: 'farm', coopId: 'coop', title: 'Clean', category: 'cleaning',
      frequencyDays: 7, withdrawalDays: 0, nextDueDate: '2026-12-27',
      lastCompletedDate: '2026-12-20', lastCompletedBy: 'Worker',
      lastCompletedByUid: 'worker', notes: '', createdBy: 'owner',
      verificationStatus: 'pending', verifiedBy: '', createdAt: now, updatedAt: now,
    });
  });
  const task = doc(userDb('worker2'), 'farms', 'farm', 'maintenance', 'task');
  await assert.rejects(updateDoc(task, { nextDueDate: '2027-01-03', updatedAt: serverTimestamp() }));
  await updateDoc(task, {
    nextDueDate: '2027-01-03', lastCompletedByUid: 'worker2', updatedAt: serverTimestamp(),
  });
});

test('a deletion lock blocks the affected user and prevents their membership being recreated', async () => {
  const owner = ownerDb();
  const worker = workerDb();
  await assert.rejects(setDoc(doc(worker, 'accountDeletionLocks', 'worker'), { pending: true }));
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'accountDeletionLocks', 'worker'), { pending: true });
  });
  await assert.rejects(getDoc(doc(worker, 'farms', 'farm', 'coops', 'coop')));
  await environment.withSecurityRulesDisabled(async (context) => {
    await deleteDoc(doc(context.firestore(), 'farms', 'farm', 'members', 'worker'));
  });
  await assert.rejects(setDoc(doc(owner, 'farms', 'farm', 'members', 'worker'), {
    farmId: 'farm', uid: 'worker', displayName: 'Worker', role: 'worker',
    status: 'active', addedBy: 'owner', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  assert.equal((await getDoc(doc(owner, 'farms', 'farm', 'coops', 'coop'))).exists(), true);
});

test('a farm owner cannot approve or change a join request while its user is being deleted', async () => {
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const now = Timestamp.now();
    await setDoc(doc(db, 'farms', 'farm', 'joinRequests', 'worker'), {
      farmId: 'farm', uid: 'worker', displayName: 'Worker', inviteCode: 'ABCDEFGH',
      status: 'pending', createdAt: now, updatedAt: now,
    });
    await setDoc(doc(db, 'accountDeletionLocks', 'worker'), { pending: true });
  });
  const owner = ownerDb();
  await assert.rejects(updateDoc(doc(owner, 'farms', 'farm', 'joinRequests', 'worker'), {
    status: 'approved', updatedAt: serverTimestamp(),
  }));
  await assert.rejects(updateDoc(doc(owner, 'farms', 'farm', 'joinRequests', 'worker'), {
    status: 'rejected', updatedAt: serverTimestamp(),
  }));
});

test('a farm owner deletion lock blocks worker access and new join requests', async () => {
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'accountDeletionLocks', 'owner'), { pending: true });
    await setDoc(doc(db, 'farmInvites', 'ABCDEFGH'), {
      inviteCode: 'ABCDEFGH', farmId: 'farm', ownerId: 'owner',
      farmName: 'Farm', active: true, createdAt: Timestamp.now(),
    });
  });
  const worker = workerDb();
  await assert.rejects(getDoc(doc(worker, 'farms', 'farm', 'coops', 'coop')));
  await assert.rejects(getDoc(doc(worker, 'farmInvites', 'ABCDEFGH')));
  await assert.rejects(setDoc(doc(worker, 'farms', 'farm', 'joinRequests', 'worker'), {
    farmId: 'farm', uid: 'worker', displayName: 'Worker', inviteCode: 'ABCDEFGH',
    status: 'pending', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  assert.equal((await getDoc(doc(worker, 'farmInvites', 'NOTFOUND'))).exists(), false);
});

test('profiles cannot add a locked or deleted farm back into their references', async () => {
  const worker = workerDb();
  const profile = doc(worker, 'users', 'worker');
  await environment.withSecurityRulesDisabled(async (context) => {
    const admin = context.firestore();
    const now = Timestamp.now();
    await setDoc(doc(admin, 'users', 'worker'), {
      uid: 'worker', displayName: 'Worker', photoURL: '', defaultFarmId: '',
      activeFarmId: '', joinedFarmIds: [], createdAt: now, updatedAt: now,
    });
    await setDoc(doc(admin, 'accountDeletionLocks', 'owner'), { pending: true });
  });
  await assert.rejects(updateDoc(profile, { joinedFarmIds: ['farm'], updatedAt: serverTimestamp() }));
  await assert.rejects(updateDoc(profile, { activeFarmId: 'farm', updatedAt: serverTimestamp() }));
  await assert.rejects(updateDoc(profile, { defaultFarmId: 'farm', updatedAt: serverTimestamp() }));
  await environment.withSecurityRulesDisabled(async (context) => {
    await deleteDoc(doc(context.firestore(), 'accountDeletionLocks', 'owner'));
  });
  await updateDoc(profile, { joinedFarmIds: ['farm'], updatedAt: serverTimestamp() });
  await updateDoc(profile, { activeFarmId: 'farm', updatedAt: serverTimestamp() });
  await environment.withSecurityRulesDisabled(async (context) => {
    await deleteDoc(doc(context.firestore(), 'farms', 'farm'));
  });
  await updateDoc(profile, { joinedFarmIds: [], activeFarmId: '', updatedAt: serverTimestamp() });
  await assert.rejects(updateDoc(profile, { joinedFarmIds: ['farm'], updatedAt: serverTimestamp() }));
});

test('editing a coop preserves feed logs recorded after the editor opened', async () => {
  const db = ownerDb();
  const coop = doc(db, 'farms', 'farm', 'coops', 'coop');
  const input = {
    name: 'Updated Coop', purpose: 'layer' as const, capacity: 20,
    feedStockLbs: 40, feedCapacityLbs: 100, dailyFeedBurnLbs: 1,
    lowFeedThresholdPct: 25, notes: '',
  };
  await updateDoc(coop, { feedStockLbs: 30, updatedAt: serverTimestamp() });
  await saveCoopUpdate(db, 'farm', 'coop', input, 40);
  assert.equal((await getDoc(coop)).data()?.feedStockLbs, 30);
  await saveCoopUpdate(db, 'farm', 'coop', { ...input, feedStockLbs: 50 }, 40);
  assert.equal((await getDoc(coop)).data()?.feedStockLbs, 40);
});

test('farm access appears after approval and disappears on revocation without signing in again', async () => {
  const worker = workerDb();
  await environment.withSecurityRulesDisabled(async (context) => {
    await deleteDoc(doc(context.firestore(), 'farms', 'farm', 'members', 'worker'));
  });
  let latest: AvailableFarm[] = [];
  let observedInitial = false;
  let resolveChange: (() => void) | undefined;
  const unsubscribe = watchAvailableFarms(
    worker, 'worker', { defaultFarmId: 'personal', joinedFarmIds: ['farm'] },
    (farms) => { latest = farms; observedInitial = true; resolveChange?.(); },
    (error) => { throw error; }
  );
  const waitFor = async (predicate: () => boolean) => {
    const deadline = Date.now() + 5000;
    while (!predicate()) {
      if (Date.now() >= deadline) throw new Error('Timed out waiting for farm access to update.');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 50);
        resolveChange = () => { clearTimeout(timer); resolve(); };
      });
    }
  };
  try {
    await waitFor(() => observedInitial);
    await environment.withSecurityRulesDisabled(async (context) => {
      const now = Timestamp.now();
      await setDoc(doc(context.firestore(), 'farms', 'farm', 'members', 'worker'), {
        farmId: 'farm', uid: 'worker', displayName: 'Worker', role: 'worker',
        status: 'active', addedBy: 'owner', createdAt: now, updatedAt: now,
      });
    });
    await waitFor(() => latest.some((farm) => farm.id === 'farm'));
    await environment.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'farms', 'farm', 'members', 'worker'), { status: 'revoked' });
    });
    await waitFor(() => !latest.some((farm) => farm.id === 'farm'));
  } finally {
    unsubscribe();
  }
});

test('a farm owner cannot activate an unavailable paid plan', async () => {
  const db = ownerDb();
  const farm = doc(db, 'farms', 'farm');
  await updateDoc(farm, { plan: 'free', birdLimit: 25, workerLimit: 2, updatedAt: serverTimestamp() });
  await assert.rejects(updateDoc(farm, {
    plan: 'plus', birdLimit: 100, workerLimit: 2, updatedAt: serverTimestamp(),
  }));
  assert.equal((await getDoc(farm)).data()?.plan, 'free');
});

test('new and older clients can create a free farm without enabling a paid plan', async () => {
  const db = ownerDb();
  for (const workerLimit of [0, 2]) {
    await setDoc(doc(db, 'farms', `free-${workerLimit}`), {
      ownerId: 'owner', ownerName: 'Owner', name: 'Free Farm', plan: 'free',
      birdLimit: 25, workerLimit, inviteCode: 'ABCDEFGH', lowFeedNotifyEnabled: true,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  }
});
