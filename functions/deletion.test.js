import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { deleteAccountData } from './deletion.js';

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:18080') {
  throw new Error('Deletion tests require the local Firestore emulator on 127.0.0.1:18080.');
}

const app = initializeApp({ projectId: 'demo-the-coop' }, 'deletion-test');
const db = getFirestore(app, 'deletion-test');
after(() => deleteApp(app));

test('deletion removes owned data, preserves shared data, and retries after an Auth failure', async () => {
  const uid = 'deletion-test-user';
  const user = db.doc(`users/${uid}`);
  const sharedUser = db.doc('users/deletion-test-other');
  const staleUser = db.doc('users/deletion-test-stale');
  const owned = db.doc('farms/deletion-test-owned');
  const shared = db.doc('farms/deletion-test-shared');
  const orphan = db.doc('farms/deletion-test-orphan');
  const job = db.doc(`accountDeletionJobs/${uid}`);
  const lock = db.doc(`accountDeletionLocks/${uid}`);
  const invite = db.doc('farmInvites/DELETIONTEST');
  const batch = db.batch();
  batch.set(lock, { pending: true });
  batch.set(db.doc(`adReservations/${uid}`), { day: '2026-01-01', count: 1 });
  batch.set(job, { farmCursor: '' });
  batch.set(user, { defaultFarmId: owned.id, activeFarmId: owned.id, joinedFarmIds: [owned.id, shared.id] });
  batch.set(user.collection('private').doc('info'), { email: 'test@example.invalid' });
  batch.set(user.collection('feedOperations').doc('op'), { farmId: owned.id });
  batch.set(sharedUser, { defaultFarmId: 'own-farm', activeFarmId: owned.id, joinedFarmIds: ['own-farm', owned.id] });
  batch.set(staleUser, { defaultFarmId: owned.id, activeFarmId: owned.id, joinedFarmIds: [] });
  batch.set(owned, { ownerId: uid });
  batch.set(owned.collection('birds').doc('bird'), { createdBy: 'another-user' });
  batch.set(invite, { farmId: owned.id });
  batch.set(shared, { ownerId: 'another-user' });
  batch.set(shared.collection('members').doc(uid), { uid });
  batch.set(shared.collection('joinRequests').doc(uid), { uid });
  batch.set(shared.collection('birds').doc('bird'), {
    createdBy: uid, createdByName: 'Name', verifiedBy: uid, notes: 'kept',
  });
  batch.set(shared.collection('hutches').doc('hutch'), { createdBy: uid });
  batch.set(shared.collection('rabbits').doc('rabbit'), { createdBy: uid, createdByName: 'Name', verifiedBy: uid });
  batch.set(shared.collection('rabbitLitters').doc('litter'), { createdBy: uid, createdByName: 'Name', verifiedBy: uid });
  batch.set(shared.collection('maintenance').doc('task'), {
    createdBy: 'another-user', verifiedBy: uid, lastCompletedByUid: uid, lastCompletedBy: 'Name',
  });
  batch.set(orphan.collection('feedLogs').doc('log'), {
    createdBy: uid, createdByName: 'Name', verifiedBy: '', notes: 'kept',
  });
  await batch.commit();

  let deleteAttempts = 0;
  const auth = {
    async revokeRefreshTokens(id) { assert.equal(id, uid); },
    async deleteUser(id) {
      assert.equal(id, uid);
      if (++deleteAttempts === 1) throw new Error('Temporary Auth error');
    },
  };
  await assert.rejects(deleteAccountData(db, auth, uid), /Temporary Auth error/);
  assert.equal((await lock.get()).exists, true);
  await deleteAccountData(db, auth, uid);

  assert.equal((await owned.get()).exists, false);
  assert.equal((await owned.collection('birds').doc('bird').get()).exists, false);
  assert.equal((await invite.get()).exists, false);
  assert.equal((await user.get()).exists, false);
  assert.equal((await db.doc(`adReservations/${uid}`).get()).exists, false);
  assert.equal((await user.collection('private').doc('info').get()).exists, false);
  assert.equal((await user.collection('feedOperations').doc('op').get()).exists, false);
  assert.equal((await shared.get()).exists, true);
  assert.equal((await shared.collection('members').doc(uid).get()).exists, false);
  assert.equal((await shared.collection('joinRequests').doc(uid).get()).exists, false);
  assert.deepEqual((await shared.collection('birds').doc('bird').get()).data(), {
    createdBy: '', createdByName: 'Deleted user', verifiedBy: '', notes: 'kept',
  });
  assert.deepEqual((await shared.collection('hutches').doc('hutch').get()).data(), { createdBy: '' });
  for (const collection of ['rabbits', 'rabbitLitters']) {
    const id = collection === 'rabbits' ? 'rabbit' : 'litter';
    assert.deepEqual((await shared.collection(collection).doc(id).get()).data(), {
      createdBy: '', createdByName: 'Deleted user', verifiedBy: '',
    });
  }
  assert.deepEqual((await shared.collection('maintenance').doc('task').get()).data(), {
    createdBy: 'another-user', verifiedBy: '', lastCompletedByUid: '', lastCompletedBy: 'Deleted user',
  });
  assert.deepEqual((await orphan.collection('feedLogs').doc('log').get()).data(), {
    createdBy: '', createdByName: 'Deleted user', verifiedBy: '', notes: 'kept',
  });
  const other = (await sharedUser.get()).data();
  assert.equal(other.activeFarmId, 'own-farm');
  assert.deepEqual(other.joinedFarmIds, ['own-farm']);
  const stale = (await staleUser.get()).data();
  assert.equal(stale.activeFarmId, '');
  assert.equal(stale.defaultFarmId, '');
  assert.equal(deleteAttempts, 2);
});

test('deletion refuses to run without its server-controlled lock', async () => {
  const uid = 'deletion-test-unlocked';
  await db.doc(`accountDeletionJobs/${uid}`).set({});
  await assert.rejects(deleteAccountData(db, {}, uid), /Deletion lock is missing/);
});

test('deletion stops before removing an account with an orphaned default farm', async () => {
  const uid = 'deletion-test-orphan-owner';
  const farm = db.doc('farms/deletion-test-missing-default');
  const batch = db.batch();
  batch.set(db.doc(`accountDeletionJobs/${uid}`), {});
  batch.set(db.doc(`accountDeletionLocks/${uid}`), {});
  batch.set(db.doc(`users/${uid}`), { defaultFarmId: farm.id });
  batch.set(farm.collection('birds').doc('bird'), { notes: 'needs review' });
  await batch.commit();
  await assert.rejects(deleteAccountData(db, {}, uid), /orphaned data/);
  assert.equal((await db.doc(`users/${uid}`).get()).exists, true);
  assert.equal((await farm.collection('birds').doc('bird').get()).exists, true);
});
