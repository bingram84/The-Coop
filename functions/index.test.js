import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { getApps, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:18080') {
  throw new Error('Deletion tests require the local Firestore emulator on 127.0.0.1:18080.');
}
if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:19099') {
  throw new Error('Deletion tests require the local Auth emulator on 127.0.0.1:19099.');
}
process.env.GCLOUD_PROJECT = 'demo-the-coop';
process.env.COOP_DELETION_ENABLED = 'true';
process.env.COOP_AUTH_SCOPE_CONFIRMED = 'true';
const { reserveAd, requestAccountDeletion, startAccountDeletion, retryAccountDeletions } = await import('./index.js');
const db = getFirestore('ai-studio-c1bb393e-aebe-4587-86ad-42bcc263bc4b');
after(async () => Promise.all(getApps().map((app) => deleteApp(app))));

test('ad reservations require the server flag and a verified signed-in user', async () => {
  delete process.env.COOP_ADS_ENABLED;
  await assert.rejects(reserveAd.run({}), { code: 'failed-precondition' });
  process.env.COOP_ADS_ENABLED = 'true';
  try {
    await assert.rejects(reserveAd.run({}), { code: 'unauthenticated' });
    await assert.rejects(reserveAd.run({ auth: { uid: 'ad-test', token: { email_verified: false } } }), {
      code: 'unauthenticated',
    });
    const request = { auth: { uid: 'ad-test', token: { email_verified: true } } };
    assert.deepEqual(await reserveAd.run(request), { allowed: true });
    assert.deepEqual(await reserveAd.run(request), { allowed: false });
    await db.doc('adReservations/ad-test').delete();
  } finally {
    delete process.env.COOP_ADS_ENABLED;
  }
});

test('requests require a verified recently authenticated user', async () => {
  const now = Math.floor(Date.now() / 1000);
  await assert.rejects(requestAccountDeletion.run({}), { code: 'unauthenticated' });
  await assert.rejects(requestAccountDeletion.run({
    auth: { uid: 'user', token: { email_verified: false, auth_time: now } },
  }), { code: 'unauthenticated' });
  await assert.rejects(requestAccountDeletion.run({
    auth: { uid: 'user', token: { email_verified: true, auth_time: now - 301 } },
  }), { code: 'failed-precondition' });
});

test('requests cannot be accepted while the service is disabled', async () => {
  process.env.COOP_DELETION_ENABLED = 'false';
  try {
    await assert.rejects(requestAccountDeletion.run({
      auth: { uid: 'user', token: { email_verified: true, auth_time: Math.floor(Date.now() / 1000) } },
    }), { code: 'failed-precondition' });
  } finally {
    process.env.COOP_DELETION_ENABLED = 'true';
  }
});

test('requests cannot be accepted until the shared Auth scope is confirmed', async () => {
  process.env.COOP_AUTH_SCOPE_CONFIRMED = 'false';
  try {
    await assert.rejects(requestAccountDeletion.run({
      auth: { uid: 'user', token: { email_verified: true, auth_time: Math.floor(Date.now() / 1000) } },
    }), { code: 'failed-precondition' });
  } finally {
    process.env.COOP_AUTH_SCOPE_CONFIRMED = 'true';
  }
});

test('request atomically creates a lock and idempotent job in the named database', async () => {
  const uid = 'deletion-request-test';
  const request = {
    auth: { uid, token: { email_verified: true, auth_time: Math.floor(Date.now() / 1000) } },
  };
  assert.deepEqual(await requestAccountDeletion.run(request), { accepted: true });
  assert.deepEqual(await requestAccountDeletion.run(request), { accepted: true });
  assert.equal((await db.doc(`accountDeletionLocks/${uid}`).get()).exists, true);
  assert.equal((await db.doc(`accountDeletionJobs/${uid}`).get()).get('status'), 'pending');
  await db.doc(`accountDeletionLocks/${uid}`).delete();
  await db.doc(`accountDeletionJobs/${uid}`).delete();
});

test('inconsistent lock and job state requires support instead of recreating either', async () => {
  const uid = 'deletion-inconsistent-test';
  await db.doc(`accountDeletionLocks/${uid}`).set({});
  await assert.rejects(requestAccountDeletion.run({
    auth: { uid, token: { email_verified: true, auth_time: Math.floor(Date.now() / 1000) } },
  }), { code: 'failed-precondition' });
  assert.equal((await db.doc(`accountDeletionJobs/${uid}`).get()).exists, false);
  await db.doc(`accountDeletionLocks/${uid}`).delete();
});

test('a queued request deletes Auth and retains its lock until the safety period expires', async () => {
  const uid = 'deletion-end-to-end-test';
  const auth = getAuth();
  await auth.createUser({ uid });
  await db.doc(`users/${uid}`).set({ defaultFarmId: 'deletion-end-to-end-farm' });
  await db.doc('farms/deletion-end-to-end-farm').set({ ownerId: uid });
  await requestAccountDeletion.run({
    auth: { uid, token: { email_verified: true, auth_time: Math.floor(Date.now() / 1000) } },
  });
  const job = db.doc(`accountDeletionJobs/${uid}`);
  const lock = db.doc(`accountDeletionLocks/${uid}`);
  await Promise.all([
    startAccountDeletion.run({ data: { ref: job } }),
    startAccountDeletion.run({ data: { ref: job } }),
  ]);
  await assert.rejects(auth.getUser(uid), { code: 'auth/user-not-found' });
  assert.equal((await db.doc(`users/${uid}`).get()).exists, false);
  assert.equal((await job.get()).get('status'), 'complete');
  assert.equal((await lock.get()).exists, true);
  await retryAccountDeletions.run({});
  assert.equal((await lock.get()).exists, true);
  await job.update({ completedAt: Timestamp.fromMillis(Date.now() - 25 * 60 * 60 * 1000) });
  await retryAccountDeletions.run({});
  assert.equal((await lock.get()).exists, false);
  assert.equal((await job.get()).exists, false);
});

test('a job needing orphan review stays locked and exposes its failure for support', async () => {
  const uid = 'deletion-end-to-end-orphan';
  const farm = db.doc('farms/deletion-end-to-end-orphan-farm');
  const job = db.doc(`accountDeletionJobs/${uid}`);
  const lock = db.doc(`accountDeletionLocks/${uid}`);
  await getAuth().createUser({ uid });
  await db.doc(`users/${uid}`).set({ defaultFarmId: farm.id });
  await farm.collection('birds').doc('bird').set({ name: 'Bird' });
  await requestAccountDeletion.run({
    auth: { uid, token: { email_verified: true, auth_time: Math.floor(Date.now() / 1000) } },
  });
  await assert.rejects(startAccountDeletion.run({ data: { ref: job } }), {
    code: 'deletion/orphaned-default-farm',
  });
  const failedJob = await job.get();
  assert.equal(failedJob.get('status'), 'pending');
  assert.equal(failedJob.get('attempts'), 1);
  assert.equal(failedJob.get('lastFailure'), 'orphaned-default-farm');
  assert.equal((await lock.get()).exists, true);
  assert.equal((await getAuth().getUser(uid)).uid, uid);
  assert.equal((await farm.collection('birds').doc('bird').get()).exists, true);
  await farm.collection('birds').doc('bird').delete();
  await db.doc(`users/${uid}`).delete();
  await lock.delete();
  await job.delete();
  await getAuth().deleteUser(uid);
});
