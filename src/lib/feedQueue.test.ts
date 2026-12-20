import assert from 'node:assert/strict';
import { test } from 'node:test';
import 'fake-indexeddb/auto';
import { enqueueFeedOperation, listFeedOperations, removeFeedOperation, type FeedOperation } from './feedQueue';

Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true });

test('queued feed changes survive reopening, stay isolated by user, and can be removed', async () => {
  const first: FeedOperation = {
    id: 'op-first', uid: 'owner', farmId: 'farm', createdAt: 1, kind: 'verify', logId: 'log-first',
  };
  const second: FeedOperation = {
    id: 'op-second', uid: 'owner', farmId: 'farm', createdAt: 2, kind: 'verify', logId: 'log-second',
  };
  const other: FeedOperation = {
    id: 'op-other', uid: 'other', farmId: 'farm', createdAt: 3, kind: 'verify', logId: 'log-other',
  };
  await enqueueFeedOperation(second);
  await enqueueFeedOperation(other);
  await enqueueFeedOperation(first);
  assert.deepEqual(await listFeedOperations('owner'), [second, first]);
  await assert.rejects(enqueueFeedOperation(first));
  await removeFeedOperation(first.id);
  assert.deepEqual(await listFeedOperations('owner'), [second]);
  assert.deepEqual(await listFeedOperations('other'), [other]);
});
