import type { MemberRole } from '../types';

export type FeedOperation =
  | {
      id: string;
      uid: string;
      farmId: string;
      createdAt: number;
      kind: 'create';
      logId: string;
      coopId: string;
      userName: string;
      role: MemberRole;
      input: {
        type: 'refill' | 'usage';
        amountLbs: number;
        feedBrand: string;
        costUsd: number;
        date: string;
        notes: string;
      };
    }
  | {
      id: string;
      uid: string;
      farmId: string;
      createdAt: number;
      kind: 'verify';
      logId: string;
    };

const DATABASE = 'coop-feed-queue';
const STORE = 'operations';
export const FEED_QUEUE_CHANGED = 'coop-feed-queue-changed';

function openQueue(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'sequence', autoIncrement: true });
      store.createIndex('id', 'id', { unique: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open the offline feed queue.'));
    request.onblocked = () => reject(new Error('The offline feed queue is blocked by another tab.'));
  });
}

async function runQueueRequest<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const database = await openQueue();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error('Unable to access the offline feed queue.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('The offline feed queue was interrupted.'));
    });
  } finally {
    database.close();
  }
}

export async function enqueueFeedOperation(operation: FeedOperation): Promise<void> {
  await runQueueRequest('readwrite', (store) => store.add(operation));
  window.dispatchEvent(new Event(FEED_QUEUE_CHANGED));
}

export async function listFeedOperations(uid: string): Promise<FeedOperation[]> {
  const operations = await runQueueRequest<Array<FeedOperation & { sequence: number }>>('readonly', (store) => store.getAll());
  return operations.filter((operation) => operation.uid === uid).map(({ sequence, ...operation }) => operation);
}

export async function removeFeedOperation(id: string): Promise<void> {
  await runQueueRequest('readwrite', (store) => {
    const request = store.index('id').getKey(id);
    request.onsuccess = () => {
      if (request.result !== undefined) store.delete(request.result);
    };
    return request;
  });
  window.dispatchEvent(new Event(FEED_QUEUE_CHANGED));
}
