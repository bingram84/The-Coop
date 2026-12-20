import { FieldPath } from 'firebase-admin/firestore';

function isLegacyCompletion(data) {
  return typeof data.lastCompletedBy === 'string' && data.lastCompletedBy !== '' &&
    (data.lastCompletedByUid === undefined || data.lastCompletedByUid === '');
}

export async function migrateLegacyCompletionNames(db, { apply = false } = {}) {
  const result = { examined: 0, legacy: 0, changed: 0 };
  const farms = await db.collection('farms').listDocuments();
  for (const farm of farms) {
    let cursor;
    for (;;) {
      let query = farm.collection('maintenance').orderBy(FieldPath.documentId()).limit(100);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      if (page.empty) break;
      for (const task of page.docs) {
        result.examined++;
        if (!isLegacyCompletion(task.data())) continue;
        result.legacy++;
        if (!apply) continue;
        const changed = await db.runTransaction(async (transaction) => {
          const current = await transaction.get(task.ref);
          if (!current.exists || !isLegacyCompletion(current.data())) return false;
          transaction.update(task.ref, { lastCompletedBy: '', lastCompletedByUid: '' });
          return true;
        });
        if (changed) result.changed++;
      }
      cursor = page.docs[page.docs.length - 1];
    }
  }
  return result;
}
