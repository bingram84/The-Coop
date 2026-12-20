import { doc, increment, serverTimestamp, updateDoc, type Firestore, type UpdateData, type DocumentData } from 'firebase/firestore';
import type { CoopInput } from './farmService';

export async function saveCoopUpdate(
  db: Firestore,
  farmId: string,
  coopId: string,
  input: CoopInput,
  originalFeedStockLbs: number
): Promise<void> {
  const stock = Math.max(0, Math.min(100000, Number(input.feedStockLbs) || 0));
  const stockDelta = Math.round((stock - originalFeedStockLbs) * 1000000) / 1000000;
  const updates: UpdateData<DocumentData> = {
    name: String(input.name ?? '').trim().slice(0, 64) || 'Coop',
    purpose: input.purpose,
    capacity: Math.max(1, Math.min(50000, Math.round(input.capacity))),
    feedCapacityLbs: Math.max(1, Math.min(100000, Number(input.feedCapacityLbs) || 50)),
    dailyFeedBurnLbs: Math.max(0, Math.min(5000, Number(input.dailyFeedBurnLbs) || 0)),
    lowFeedThresholdPct: Math.max(5, Math.min(80, Math.round(input.lowFeedThresholdPct || 25))),
    notes: String(input.notes ?? '').trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  };
  if (stockDelta !== 0) updates.feedStockLbs = increment(stockDelta);
  await updateDoc(doc(db, 'farms', farmId, 'coops', coopId), updates);
}
