import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { reserveFullScreenAd } from './adReservations.js';

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:18080') {
  throw new Error('Ad reservation tests require the local Firestore emulator on 127.0.0.1:18080.');
}
const app = initializeApp({ projectId: 'demo-the-coop' }, 'ad-reservation-test');
const db = getFirestore(app, 'ad-reservation-test');
after(() => deleteApp(app));

test('shares the ten-per-UTC-day limit and three-minute spacing across reservations', async () => {
  const uid = 'ad-limit-user';
  const start = Date.parse('2026-01-01T12:00:00Z');
  assert.equal((await reserveFullScreenAd(db, uid, start)).allowed, true);
  assert.equal((await reserveFullScreenAd(db, uid, start + 180_000)).allowed, false);
  assert.equal((await reserveFullScreenAd(db, uid, start + 184_999)).allowed, false);
  for (let i = 1; i < 10; i++) {
    assert.equal((await reserveFullScreenAd(db, uid, start + i * 185_000)).allowed, true);
  }
  assert.equal((await reserveFullScreenAd(db, uid, start + 10 * 185_000)).allowed, false);
  assert.equal((await reserveFullScreenAd(db, uid, Date.parse('2026-01-02T12:00:00Z'))).allowed, true);
});

test('concurrent requests cannot both reserve an ad, and locked accounts cannot reserve', async () => {
  const uid = 'ad-concurrent-user';
  const now = Date.parse('2026-01-01T12:00:00Z');
  const results = await Promise.all(Array.from({ length: 4 }, () => reserveFullScreenAd(db, uid, now)));
  assert.equal(results.filter((result) => result.allowed).length, 1);
  await db.doc(`accountDeletionLocks/${uid}`).set({});
  assert.equal((await reserveFullScreenAd(db, uid, now + 185_000)).allowed, false);
});

test('prevents a reservation at the UTC day boundary and fails on invalid state', async () => {
  assert.equal((await reserveFullScreenAd(db, 'boundary', Date.parse('2026-01-01T23:59:59.500Z'))).allowed, false);
  await db.doc('adReservations/invalid').set({ day: '2026-01-01', count: 'wrong' });
  await assert.rejects(reserveFullScreenAd(db, 'invalid', Date.parse('2026-01-01T12:00:00Z')), /Invalid/);
});
