import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { migrateLegacyCompletionNames } from './legacyMigration.js';

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:18080') {
  throw new Error('Migration tests require the local Firestore emulator on 127.0.0.1:18080.');
}
const app = initializeApp({ projectId: 'demo-the-coop' }, 'legacy-migration-test');
const db = getFirestore(app, 'legacy-migration-test');
after(() => deleteApp(app));

test('legacy cleanup is dry-run by default, idempotent, and preserves attributable completions', async () => {
  const farm = db.doc('farms/migration-farm');
  const orphan = db.doc('farms/migration-orphan');
  const legacy = farm.collection('maintenance').doc('legacy');
  const attributed = farm.collection('maintenance').doc('attributed');
  const batch = db.batch();
  batch.set(farm, { ownerId: 'owner' });
  batch.set(legacy, { lastCompletedBy: 'Old name', lastCompletedDate: '2026-01-01' });
  batch.set(attributed, { lastCompletedBy: 'Current name', lastCompletedByUid: 'user' });
  batch.set(orphan.collection('maintenance').doc('legacy'), { lastCompletedBy: 'Orphan name' });
  await batch.commit();

  assert.deepEqual(await migrateLegacyCompletionNames(db), { examined: 3, legacy: 2, changed: 0 });
  assert.equal((await legacy.get()).get('lastCompletedBy'), 'Old name');
  assert.deepEqual(await migrateLegacyCompletionNames(db, { apply: true }), { examined: 3, legacy: 2, changed: 2 });
  assert.deepEqual((await legacy.get()).data(), {
    lastCompletedBy: '', lastCompletedByUid: '', lastCompletedDate: '2026-01-01',
  });
  assert.equal((await attributed.get()).get('lastCompletedBy'), 'Current name');
  assert.equal((await orphan.collection('maintenance').doc('legacy').get()).get('lastCompletedBy'), '');
  assert.deepEqual(await migrateLegacyCompletionNames(db, { apply: true }), { examined: 3, legacy: 0, changed: 0 });
});
