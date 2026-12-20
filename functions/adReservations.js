import { Timestamp } from 'firebase-admin/firestore';

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_RESERVATION_GAP_MS = 185_000;

export async function reserveFullScreenAd(db, uid, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  const dayEnd = Date.parse(`${day}T00:00:00.000Z`) + DAY_MS;
  if (dayEnd - now <= 10_000) return { allowed: false };

  const reservation = db.collection('adReservations').doc(uid);
  const lock = db.collection('accountDeletionLocks').doc(uid);
  return db.runTransaction(async (transaction) => {
    const [snapshot, locked] = await transaction.getAll(reservation, lock);
    if (locked.exists) return { allowed: false };
    const data = snapshot.data();
    const count = data?.day === day ? data.count : 0;
    const last = data?.lastReservedAt;
    if (!Number.isInteger(count) || count < 0 || (last && typeof last.toMillis !== 'function')) {
      throw new Error('Invalid full-screen ad reservation state.');
    }
    if (count >= 10 || (last && now - last.toMillis() < MIN_RESERVATION_GAP_MS)) {
      return { allowed: false };
    }
    transaction.set(reservation, { day, count: count + 1, lastReservedAt: Timestamp.fromMillis(now) });
    return { allowed: true };
  });
}
