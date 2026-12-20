import { FieldValue } from 'firebase-admin/firestore';

const CONTRIBUTION_COLLECTIONS = ['coops', 'birds', 'eggLogs', 'feedLogs', 'meatLogs', 'maintenance', 'hutches', 'rabbits', 'rabbitLitters'];
const PAGE_SIZE = 100;

async function deleteMatches(query, db) {
  for (;;) {
    const snapshot = await query.limit(PAGE_SIZE).get();
    if (snapshot.empty) return;
    const batch = db.batch();
    for (const doc of snapshot.docs) batch.delete(doc.ref);
    await batch.commit();
  }
}

async function removeFarmFromProfiles(db, farmId) {
  const users = db.collection('users');
  const queries = [
    users.where('joinedFarmIds', 'array-contains', farmId),
    users.where('activeFarmId', '==', farmId),
    users.where('defaultFarmId', '==', farmId),
  ];
  for (const query of queries) {
    for (;;) {
      const snapshot = await query.limit(PAGE_SIZE).get();
      if (snapshot.empty) break;
      for (const profile of snapshot.docs) {
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(profile.ref);
          const data = current.data();
          if (!data) return;
          const updates = {};
          if (Array.isArray(data.joinedFarmIds) && data.joinedFarmIds.includes(farmId)) {
            updates.joinedFarmIds = data.joinedFarmIds.filter((id) => id !== farmId);
          }
          if (data.activeFarmId === farmId) {
            updates.activeFarmId = typeof data.defaultFarmId === 'string' && data.defaultFarmId !== farmId
              ? data.defaultFarmId : '';
          }
          if (data.defaultFarmId === farmId) updates.defaultFarmId = '';
          if (Object.keys(updates).length) {
            updates.updatedAt = FieldValue.serverTimestamp();
            transaction.update(profile.ref, updates);
          }
        });
      }
    }
  }
}

async function removeOwnedFarms(db, uid) {
  for (;;) {
    const owned = await db.collection('farms').where('ownerId', '==', uid).limit(1).get();
    if (owned.empty) return;
    const farm = owned.docs[0];
    await removeFarmFromProfiles(db, farm.id);
    await deleteMatches(db.collection('farmInvites').where('farmId', '==', farm.id), db);
    await db.recursiveDelete(farm.ref);
  }
}

async function checkOrphanedDefaultFarm(db, uid) {
  const profile = await db.collection('users').doc(uid).get();
  const farmId = profile.get('defaultFarmId');
  if (typeof farmId !== 'string' || !farmId || farmId.includes('/')) return;
  const farm = db.collection('farms').doc(farmId);
  if (!(await farm.get()).exists && (await farm.listCollections()).length) {
    const error = new Error('The default farm has orphaned data and requires support review.');
    error.code = 'deletion/orphaned-default-farm';
    throw error;
  }
}

export function anonymizedFields(data, uid) {
  const updates = {};
  if (data.createdBy === uid) {
    updates.createdBy = '';
    if ('createdByName' in data) updates.createdByName = 'Deleted user';
  }
  if (data.verifiedBy === uid) updates.verifiedBy = '';
  if (data.lastCompletedByUid === uid) {
    updates.lastCompletedByUid = '';
    updates.lastCompletedBy = 'Deleted user';
  }
  return updates;
}

async function anonymizeMatches(db, collection, field, uid) {
  const query = collection.where(field, '==', uid);
  for (;;) {
    const snapshot = await query.limit(PAGE_SIZE).get();
    if (snapshot.empty) return;
    for (const record of snapshot.docs) {
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(record.ref);
        if (!current.exists) return;
        const updates = anonymizedFields(current.data(), uid);
        if (Object.keys(updates).length) transaction.update(record.ref, updates);
      });
    }
  }
}

async function cleanSharedFarm(db, farm, uid) {
  await Promise.all([
    farm.collection('members').doc(uid).delete(),
    farm.collection('joinRequests').doc(uid).delete(),
  ]);
  for (const name of CONTRIBUTION_COLLECTIONS) {
    const collection = farm.collection(name);
    await anonymizeMatches(db, collection, 'createdBy', uid);
    if (name !== 'coops' && name !== 'hutches') await anonymizeMatches(db, collection, 'verifiedBy', uid);
    if (name === 'maintenance') await anonymizeMatches(db, collection, 'lastCompletedByUid', uid);
  }
}

// A caller must hold a lease on the job and deploy the matching lock rules first.
export async function deleteAccountData(db, auth, uid) {
  const job = db.collection('accountDeletionJobs').doc(uid);
  const jobSnapshot = await job.get();
  if (!jobSnapshot.exists) throw new Error('Deletion job is missing.');
  if (!(await db.collection('accountDeletionLocks').doc(uid).get()).exists) {
    throw new Error('Deletion lock is missing.');
  }
  await checkOrphanedDefaultFarm(db, uid);

  try {
    await auth.revokeRefreshTokens(uid);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
  }

  await removeOwnedFarms(db, uid);
  await deleteMatches(db.collection('farmInvites').where('ownerId', '==', uid), db);

  // listDocuments includes missing parent documents with surviving subcollections.
  const farms = await db.collection('farms').listDocuments();
  farms.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const cursor = jobSnapshot.get('farmCursor') ?? '';
  for (const farm of farms) {
    if (farm.id <= cursor) continue;
    await cleanSharedFarm(db, farm, uid);
    await job.update({ farmCursor: farm.id });
  }

  await db.recursiveDelete(db.collection('users').doc(uid));
  await db.collection('adReservations').doc(uid).delete();
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
  }
}
