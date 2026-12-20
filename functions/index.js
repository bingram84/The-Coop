import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { deleteAccountData } from './deletion.js';
import { reserveFullScreenAd } from './adReservations.js';

initializeApp();
const database = 'ai-studio-c1bb393e-aebe-4587-86ad-42bcc263bc4b';
const db = getFirestore(database);
const auth = getAuth();
const leaseMillis = 10 * 60 * 1000;
const retentionMillis = 24 * 60 * 60 * 1000;

export const reserveAd = onCall({ region: 'us-east1' }, async (request) => {
  if (process.env.COOP_ADS_ENABLED !== 'true') {
    throw new HttpsError('failed-precondition', 'Advertising is not available.');
  }
  if (!request.auth || request.auth.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'A verified account is required.');
  }
  return reserveFullScreenAd(db, request.auth.uid);
});

export const requestAccountDeletion = onCall({ region: 'us-east1' }, async (request) => {
  if (process.env.COOP_DELETION_ENABLED !== 'true' || process.env.COOP_AUTH_SCOPE_CONFIRMED !== 'true') {
    throw new HttpsError('failed-precondition', 'Account deletion is not available yet. Contact support.');
  }
  const identity = request.auth;
  if (!identity || identity.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Sign in with a verified account.');
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  const authTime = identity.token.auth_time;
  if (typeof authTime !== 'number' || authTime > nowSeconds + 60 || nowSeconds - authTime > 300) {
    throw new HttpsError('failed-precondition', 'Sign in again before requesting deletion.');
  }
  const uid = identity.uid;
  const lock = db.collection('accountDeletionLocks').doc(uid);
  const job = db.collection('accountDeletionJobs').doc(uid);
  await db.runTransaction(async (transaction) => {
    const [existingLock, existingJob] = await transaction.getAll(lock, job);
    if (existingLock.exists && existingJob.exists) return;
    if (existingLock.exists || existingJob.exists) {
      throw new HttpsError('failed-precondition', 'Contact support about your deletion request.');
    }
    transaction.create(lock, { createdAt: FieldValue.serverTimestamp() });
    transaction.create(job, {
      status: 'pending',
      farmCursor: '',
      lastAttempt: Timestamp.fromMillis(0),
      createdAt: FieldValue.serverTimestamp(),
    });
  });
  return { accepted: true };
});

async function runJob(ref) {
  const leased = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists || snapshot.get('status') !== 'pending') return false;
    const lease = snapshot.get('leaseUntil');
    const now = Date.now();
    if (lease && lease.toMillis() > now) return false;
    transaction.update(ref, {
      leaseUntil: Timestamp.fromMillis(now + leaseMillis),
      lastAttempt: Timestamp.fromMillis(now),
      attempts: FieldValue.increment(1),
    });
    return true;
  });
  if (!leased) return;
  try {
    await deleteAccountData(db, auth, ref.id);
    await ref.update({
      status: 'complete',
      completedAt: FieldValue.serverTimestamp(),
      leaseUntil: FieldValue.delete(),
      lastFailure: FieldValue.delete(),
    });
  } catch (error) {
    await ref.update({
      leaseUntil: FieldValue.delete(),
      lastFailure: error.code === 'deletion/orphaned-default-farm'
        ? 'orphaned-default-farm' : 'retryable-failure',
    });
    throw error;
  }
}

export const startAccountDeletion = onDocumentCreated({
  document: 'accountDeletionJobs/{uid}',
  database,
  region: 'us-east1',
  retry: true,
  timeoutSeconds: 540,
}, async (event) => {
  if (event.data) await runJob(event.data.ref);
});

export const retryAccountDeletions = onSchedule({
  schedule: 'every 15 minutes',
  region: 'us-east1',
  timeoutSeconds: 540,
}, async () => {
  const jobs = await db.collection('accountDeletionJobs').get();
  const pending = jobs.docs
    .filter((job) => job.get('status') === 'pending')
    .sort((a, b) => a.get('lastAttempt').toMillis() - b.get('lastAttempt').toMillis());
  for (const job of pending) {
    try {
      await runJob(job.ref);
    } catch (error) {
      console.error('Account deletion will be retried.', error.code || 'unknown');
    }
  }
  for (const job of jobs.docs) {
    const completedAt = job.get('completedAt');
    if (job.get('status') !== 'complete' || !completedAt ||
        completedAt.toMillis() + retentionMillis > Date.now()) continue;
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(job.ref);
      const finished = current.get('completedAt');
      if (current.get('status') !== 'complete' || !finished ||
          finished.toMillis() + retentionMillis > Date.now()) return;
      transaction.delete(db.collection('accountDeletionLocks').doc(job.id));
      transaction.delete(job.ref);
    });
  }
});
