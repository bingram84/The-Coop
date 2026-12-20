import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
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
