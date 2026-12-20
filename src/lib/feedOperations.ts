import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import type { FeedOperation } from './feedQueue';

export async function applyFeedOperation(db: Firestore, operation: FeedOperation): Promise<void> {
  const markerRef = doc(db, 'users', operation.uid, 'feedOperations', operation.id);
  const logRef = doc(db, 'farms', operation.farmId, 'feedLogs', operation.logId);
  await runTransaction(db, async (transaction) => {
    const marker = await transaction.get(markerRef);
    if (marker.exists()) return;

    const log = await transaction.get(logRef);
    if (operation.kind === 'create' && log.exists()) {
      throw new Error('A feed record already exists with this ID. The queued change needs attention.');
    }
    if (operation.kind === 'verify' && !log.exists()) {
      throw new Error('The feed entry to verify no longer exists.');
    }

    const existing = log.data();
    const coopId = operation.kind === 'create' ? operation.coopId : existing?.coopId;
    if (typeof coopId !== 'string') throw new Error('The feed entry has no valid coop.');
    const coopRef = doc(db, 'farms', operation.farmId, 'coops', coopId);
    const coop = await transaction.get(coopRef);
    if (!coop.exists()) throw new Error('The coop for this feed entry no longer exists.');

    const shouldUpdateStock = operation.kind === 'create'
      ? operation.role === 'owner'
      : existing?.verificationStatus === 'pending';
    const type = operation.kind === 'create' ? operation.input.type : existing?.type;
    const amount = operation.kind === 'create' ? operation.input.amountLbs : existing?.amountLbs;
    if ((type !== 'refill' && type !== 'usage') || typeof amount !== 'number' || !Number.isFinite(amount)) {
      throw new Error('The feed entry has an invalid amount or type.');
    }

    if (operation.kind === 'create') {
      transaction.set(logRef, {
        farmId: operation.farmId,
        coopId,
        ...operation.input,
        createdBy: operation.uid,
        createdByName: operation.userName,
        verificationStatus: operation.role === 'owner' ? 'verified' : 'pending',
        verifiedBy: operation.role === 'owner' ? operation.uid : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (shouldUpdateStock) {
      transaction.update(logRef, {
        verificationStatus: 'verified',
        verifiedBy: operation.uid,
        updatedAt: serverTimestamp(),
      });
    }

    if (shouldUpdateStock) {
      const data = coop.data();
      const delta = type === 'refill' ? amount : -amount;
      const nextStock = Math.max(0, Math.min(data.feedCapacityLbs, Math.round((data.feedStockLbs + delta) * 10) / 10));
      transaction.update(coopRef, { feedStockLbs: nextStock, updatedAt: serverTimestamp() });
    }
    transaction.set(markerRef, {
      farmId: operation.farmId,
      kind: operation.kind,
      createdAt: serverTimestamp(),
    });
  });
}
